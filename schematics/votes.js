import { decodeBallot, encodeBallot } from './ballot.js'

const name = 'cinderwild-workshop'
const local = 'votes', synced = 'synced'
let database, sending, requested
function open () {
  return database ??= new Promise((resolve,reject) => {
    const request = indexedDB.open(name,2)
    let blocked=false
    request.onupgradeneeded = event => {
      if (event.oldVersion<1) request.result.createObjectStore(local,{ autoIncrement:true })
      request.result.createObjectStore(synced,{ keyPath:'key' })
    }
    request.onblocked = () => {
      blocked=true
      database=undefined
      reject(Error('Close other workshop tabs to update this browser’s vote storage.'))
    }
    request.onsuccess = () => {
      const db=request.result
      if (blocked) { db.close(); return }
      db.onversionchange = () => { db.close(); database=undefined }
      resolve(db)
    }
    request.onerror = () => { database=undefined; reject(request.error) }
  })
}

async function access (store,run,mode = 'readonly') {
  const db = await open()
  return new Promise((resolve,reject) => {
    const tx = db.transaction(store,mode), request = run(tx.objectStore(store))
    tx.oncomplete = () => resolve(request.result)
    tx.onabort = () => reject(tx.error)
    tx.onerror = () => reject(tx.error)
  })
}

export const countVotes = () => access(local,store=>store.count())
export const listVotes = () => access(local,store=>store.getAll())
export const addVote = vote => access(local,store=>store.add(vote),'readwrite')

async function drain () {
  const { submitWorkshopVote: submit } = await import('/_revision/server.js')
  let count
  do {
    requested=false
    const response=await fetch('/_revision/database',{ cache:'no-store' })
    if (!response.ok) throw Error('Revision vote storage is unavailable.')
    const { id }=await response.json()
    if (!id) throw Error('Revision did not identify the vote collection.')
    const [keys,receipts]=await Promise.all([access(local,store=>store.getAllKeys()),access(synced,store=>store.getAll())])
    const sent=new Set(receipts.filter(row=>row.id===id).map(row=>row.key))
    for (const key of keys) {
      if (sent.has(key)) continue
      const ballot=await encodeBallot(await access(local,store=>store.get(key)))
      const result=await submit.withDatabase(ballot)
      if (result.id!==id) throw Error('The Revision vote collection changed during sync.')
      if (!result.answer.ok) throw Error(result.answer.err?.message || 'Revision did not save this vote.')
      await access(synced,store=>store.put({ key,id }),'readwrite')
    }
    count=keys.length
  } while (requested)
  return count
}

export function syncVotes () {
  requested=true
  return sending ??= drain().finally(()=>{ sending=undefined })
}

export async function canExportSharedVotes () {
  const { workshopVoteAccess: access }=await import('/_revision/server.js')
  try { return await access() }
  catch (error) {
    if (error.status===401 || error.status===403) return false
    throw error
  }
}

export async function listSharedVotes () {
  const { workshopVotePage: page }=await import('/_revision/server.js')
  const votes=[]
  let after=0, databaseId, skipped=0
  for (;;) {
    const { id,answer }=await page.withDatabase({ after })
    databaseId ??= id
    if (databaseId!==id) throw Error('The vote collection changed during export. Try again.')
    if (!answer.length) return { votes,skipped }
    for (const row of answer) {
      try { votes.push(await decodeBallot(row)) }
      catch { skipped++ }
    }
    after=answer.at(-1).sequence
  }
}
