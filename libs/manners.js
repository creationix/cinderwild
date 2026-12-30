// How people talk, by the land they live in. Each has twelve lines: three
// greetings, three about their lives, three strange things they have seen,
// then advice for the road, what they say when there is no news, and what
// they say to someone who puts them off.
const lines = {
  dunes:`
    Sit in the shade first. Talk second.
    You walked here? In the sun? Drink something.
    Slowly, friend. Nothing out here is worth sweating for.
    We talk at dusk, when the words don’t dry out.
    My grandmother’s house is under that dune. Her mother’s is under hers.
    I own four things. Three of them hold water.
    Some nights the dunes sing. We leave the door open and listen.
    I found a boat out there once, a hundred dunes from any water.
    The wind wrote a name in the sand. By noon it had crossed it out.
    Walk the ridges, not the hollows. And never trust a lake you haven’t touched.
    The sand moved a little. That’s news enough.
    No hurry. The sand isn’t going anywhere. Well, it is, but slowly.`,
  mesas:`
    HELLO! Sorry. You get used to shouting across a canyon.
    A new face! Sit, sit. Have I told you about the flood?
    You climbed up here? I once did it backwards, carrying a sheep.
    Every story here is true, and every year it gets truer.
    We argue with our echoes. The echoes usually win.
    My family has lived on this ledge for nine generations. Only two of us fell off.
    I shouted a question into the canyon and got an answer. I hadn’t finished asking.
    There’s a stripe in the rock with footprints in it, going straight up.
    There are doors carved in the far cliff. Nobody remembers who used them.
    Stay off the rims in a wind. If you do fall, shout something worth echoing.
    Nothing happened today, so I’ll make something up by supper.
    Take your time! I’ll tell everyone you said yes.`,
  steppe:`
    You’re on foot. We’ll try not to hold it against you.
    Good wind today. Say what you need.
    Strangers eat first here. Then they work.
    If I can see a fence, I’m too close to it.
    We settle arguments with a race. I’ve lost every argument since spring.
    A promise made here is kept. There’s nowhere to hide from a broken one.
    A rider crosses the horizon some evenings. No dust, no sound.
    The grass lay down in a circle last summer and never said why.
    My shadow got home before me once.
    You can see trouble a day away out here. It can see you too.
    Wind from the west. Grass still growing. That’s all.
    Then decide while you walk. We do.`,
  pillars:`
    Did you greet the stones on your way in? Go back and do it. I’ll wait.
    Twelve stones, twelve good mornings. You’re the thirteenth.
    Speak softly. They’ve only just stopped listening.
    I touch the same stone every morning. The one time I forgot, it rained frogs.
    We never count the stones at night. The number comes out wrong.
    My left boot goes on first. Always. I’m not saying why.
    One of the stones was facing the other way this morning.
    Put your ear to the tall one. It’s breathing, only very slowly.
    There’s a new carving on the east stone. It looks like you.
    Pass a stone on the left, never on the right. And don’t lean on any.
    All the stones are where we left them. That’s good news.
    Wise. Ask a stone first.`,
  blossom:`
    Oh, you have petals in your hair! Leave them. They suit you.
    Come in, come in! You look like somebody who needs soup.
    I had a feeling somebody nice would turn up today.
    I cried at the sunrise this morning. It was a very good one.
    I’ve written a poem about everyone in the village. Yours is half done.
    We plant a tree after every quarrel. That’s why there are so many.
    The trees flowered twice last year. The second time, only at night.
    A petal fell upward past my window. I made a wish, to be safe.
    Two trees on the hill have grown together. They started on opposite sides of the stream.
    Go by the orchards. It takes twice as long, and you won’t mind.
    Somebody is in love, but I promised not to say who.
    Of course, dear. Have you eaten?`,
  snows:`
    Door. Thank you.
    Do you still have all your fingers? Good. You’re staying for tea.
    Warm today. My eyelashes only froze once.
    We have two seasons here. Winter, and getting ready for it.
    I told a joke in the autumn. They’ll laugh when it thaws.
    Nobody here locks a door. Somebody cold might need it.
    There are footprints that start in the middle of the snowfield.
    Something knocks on the lake ice from below. We don’t knock back.
    The northern lights came down to my roof once. They smelled like tin.
    If you stop feeling the cold, turn around. If you see a light, go to it and knock.
    It snowed.
    Fine. The snow will keep.`,
  moor:`
    You came out of the fog. Are you alive? I have to ask.
    Mind the third step. It isn’t always there.
    Another lost one? No? You’re sure?
    It’s a fine dreary day. I do love a fine dreary day.
    I set an extra plate at supper. Some nights it comes back empty.
    Everyone here has a ghost story. Some of the ghosts have one about us.
    The lights on the bog know my name. They get the ending wrong.
    Someone hums in the fog at night. We’ve started humming the second part.
    The bog gave back a boot I lost as a child. It had been mended.
    Keep to the heather, where the ground is firm. If a light calls to you, be polite and keep walking.
    Nobody has sunk this week.
    Take your time. Everybody here does, even the dead ones.`,
  giants:`
    Hush a moment. There. The tree has finished its sentence.
    You walk loudly. It’s all right. You’re young.
    Welcome to the roots. Look up. Everyone does.
    I’m in no rush. That tree was a seed when this village had another name.
    We ask a tree before we cut it. It takes a year to answer.
    I’ve never seen the top of the tree I live under. I like not knowing.
    There’s a door in one of the old trunks. It goes in exactly as far as you’re brave.
    The trees lean in when somebody sings. I’ve measured it.
    One leaf has hung on the same branch for eleven winters.
    Follow the roots. They go where the water is. And listen for when the birds stop.
    A branch came down on the north side. We’re still talking about it.
    Good. Anything worth doing is worth a few rings.`,
  amber:`
    You’re just in time! We’re always about to eat.
    Grab a basket! No? Then grab a chair.
    Careful of the leaf piles. There’s usually a child in one.
    I have forty jars of jam and no shelf left to stand them on.
    We hold a feast every week of autumn, and it’s always autumn.
    If you leave here hungry, I’ll never live it down.
    The pumpkins turn to face the moon. All of them. I’ve checked.
    A scarecrow waved at me. I waved back. You don’t want to be rude.
    The same red leaf lands on my doorstep every morning.
    Pack a pie. You can eat it, trade it or throw it at something.
    The cider is ready. That’s the only news that matters.
    Think it over with a slice of something.`,
  cinder:`
    Mind the ash. It isn’t snow, so close your mouth.
    The mountain’s in a good mood. Say something nice about it.
    Come in! If the ground shakes, save your cup, not the table.
    I’ve rebuilt my house five times. I’m getting good at it.
    We never say goodbye here. We say “if it holds.”
    Everything I own fits in one bag, and the bag is by the door.
    The mountain hums before it wakes. My teeth know before I do.
    I saw somebody stroll down a river of lava with their hands in their pockets.
    There’s a flower that only opens in hot ash. I’ve never seen it closed.
    When the ground starts to drone, you have about a minute. Don’t spend it packing.
    The mountain grumbled. We told it to hush.
    Don’t think too long. It’s that kind of neighborhood.`,
  meadow:`
    Lovely day! Mind the chickens. They think they own the place.
    Oh, it’s you! I’ve heard all about you. Well, I’m about to.
    Good to see you! Sit down and tell me everybody’s business.
    I know what everyone here had for breakfast. They know I know.
    The biggest thing that ever happened here was a very large turnip.
    We wave at everyone. It saves working out who’s who.
    The sheep all stared at the same cloud yesterday. So I did too.
    A star fell near here once. The clover has been lucky ever since.
    My scarecrow’s hat keeps turning up on different people.
    Shut the gates behind you, and tell me everything when you get back.
    Somebody left a gate open. We have a fair idea who.
    Whenever suits you! I’m only dying to know.`,
  roots:`
    Mind the roots. They were here first, and they remember feet.
    You smell of open air! Stand still, I want to remember it.
    Come in, come in. Duck under the ferns.
    Nobody planted the tree. Nobody has seen the top of it, either.
    We don’t cut roots. We ask, and we build where the answer is yes.
    My roof is growing. I had to move the door again.
    Put your ear to the big root. That’s rain, a long way up.
    One root grew right around our bell. It rings when a storm is coming.
    A leaf fell down here once. A green one. We kept it in a box and it kept growing.
    Follow the roots and you can’t get lost. They all go somewhere.
    It’s quiet. You can hear the moss thinking.
    Sleep on it. Things look greener afterwards.`,
  kiln:`
    Hot day! They’re all hot days. Stand back from the fall.
    A visitor, and not even singed! Welcome to the kilns.
    Speak up! We’re all a bit deaf from the hammers.
    We sell glass to the lamp people. They have never once said it was too bright.
    My bread bakes on the windowsill. So does the windowsill.
    You can tell a smith from a glassmaker by which eyebrow is missing.
    The lava has faces in it. The old ones nod back.
    A bird flew out of my oven last winter. We don’t have birds. We don’t have winter.
    The fall stopped for one breath when I was small. Nobody breathed until it started again.
    Keep to the dark stones. The bright ones aren’t stones yet.
    Listen. The big kiln is cooling. It ticks like that when it’s pleased.
    Good glass takes its time. So can you.`,
  rime:`
    Shut the door! Oh. We don’t have one there. Come in anyway.
    You’re warm! Can I just hold your sleeve for a moment?
    Welcome to the ice. Walk like a penguin and you’ll be fine.
    We don’t say cold here. We say Tuesday.
    I’ve skated to work every day of my life. I have never once stopped gracefully.
    The boats have runners. Nobody remembers when the lake had waves.
    There’s a ship frozen under the far end. Its lamp is still lit.
    The ice sings at night. We all know the words, and nobody taught us.
    My grandfather saw something blue swim past, under his feet. It waved.
    Stay off the thin blue ice. The thick blue ice is lovely.
    The falls froze in the middle of a word. We’re still waiting to hear the end of it.
    No hurry. Nothing here has moved for a thousand years.`,
  lamps:`
    Lower your lamp. You’re dazzling half the street.
    A surfacer! Is it true that nothing holds up your sky?
    Welcome below. Sound carries here, so only say what you’d like repeated.
    I climbed the long stair once. No ceiling! I had to hold on to the grass.
    We tell time by the drip from the great roof. It has never been late.
    Down here you know people by their footsteps. Yours sound worried.
    Something very large swims in the lake. It has never once made a ripple.
    There’s a lit window across the cavern. No house. Only the window.
    Nobody built the great pillars. We found them with the lamps already lit.
    Stay by the lamps and away from the lava rivers. The long stair goes up, if you must.
    Someone dropped a spoon on the docks. The whole city heard it.
    Sleep on it. It’s always night, so start whenever you like.`
}
const read = text => text.trim().split('\n').map(s => s.trim())
export const manners = Object.fromEntries(Object.entries(lines).map(([land,text]) => {
  const all = read(text), [road,quiet,wait] = all.slice(9)
  return [land,{ hello:all.slice(0,3),life:all.slice(3,6),strange:all.slice(6,9),road,quiet,wait }]
}))
// Six people of a city under the ground, in the order of `households`. Each has
// five lines: who they are close to, a memory, a habit, a myth and what they
// miss most when their home is gone.
const below = read(`
  the lamplighter. We keep the only two fires that never go out
  We raced to relight the docks after the long dark. I won by one lamp.
  I borrow my heat from the lava river. It’s free, but it has moods.
  When I stop hammering, something under the floor hammers back.
  My forge fire went out. It had burned for a hundred years.
  the ferryman. My road stops where the water starts
  We moved a whole house across the lake once. The family stayed in for supper.
  I’ve never owned a hat or an umbrella. I hear you surfacers need both.
  One street on my round is a house longer on the way back.
  My cart is in the lake, and my bed is on top of it.
  the mushroom growers. They bring me flour no field ever saw
  My first cave loaf glowed for a week. We read by it.
  I bake by smell. It’s too dark to judge a crust.
  Dough down here always rises toward the lake.
  My oven was carved out of the rock. You can’t carry one of those home.
  whoever holds the other end of my measuring line
  We hung a bell from the great roof. It took a year, and nobody has dared to ring it.
  I check the great roof every morning. So far, so good. So far.
  This cavern is a hand taller than it was when I was young.
  My notes on the roof were in there. Somebody really should know about that crack.
  the old folks on the docks. They remember what blue looks like
  One of them cried when I showed them a sky blue thread.
  I weave with spider silk. I always ask first.
  My loom keeps making the same pattern. It looks like a map, with stairs going down.
  The last of my blue thread was in there.
  my flock. They’re blind, so they like me for my character
  I lost a lamb in the tunnels. It came home a year later, fatter than I was.
  I count the flock by their bells. One bell too many means a visitor.
  The flock bows to the lake when the lamps burn low. I’ve started bowing too.
  The flock won’t stop crying in the dark.`)
export const cityFolk = i => below.slice(i*5,i*5+5)
