# Architectural references for Cinderwild’s generators

The Library of Congress [HABS, HAER, and HALS collection](https://www.loc.gov/item/2009632512/) records more than 40,000 structures and sites. Plans show the way rooms and entrances connect. Sections show how a roof, deck, or stair meets its supports. The workshop uses those structural ideas to generate original voxel buildings at Cinderwild scale.

| Generator | Reference | What varies in the workshop |
| --- | --- | --- |
| Covered bridge | [Hyde Hall Bridge, HAER NY-330](https://tile.loc.gov/storage-services/master/pnp/habshaer/ny/ny2000/ny2005/data/ny2005data.pdf#page=4) and [New London Pike plans and section](https://www.loc.gov/resource/hhh.oh0230.sheet/?sp=3) | Span, deck height, exposed braces or siding, arch bracing, and an optional pier |
| Watermill | [John Cable Mill plan and section, HABS TN-118](https://tile.loc.gov/storage-services/master/pnp/habshaer/tn/tn0000/tn0001/data/tn0001data.pdf#page=5) and [Simpsonville Mill report](https://tile.loc.gov/storage-services/master/pnp/habshaer/md/md1300/md1338/data/md1338data.pdf#page=4) | Wheel diameter, millhouse size, a raised flume or low feed race, and wheel bracing |
| Glasshouse | [Linnaean House photos and measured drawings, HABS MO-1135-D](https://www.loc.gov/item/mo0388/) and [Kew Palm House documentation](https://whc.unesco.org/uploads/nominations/1084.pdf#page=624) | Height of the glass vault, distance between ribs, planting beds, and optional low side wings |
| Lighthouse | [Passage Island Light Station section](https://www.loc.gov/static/classroom-materials/usa-michigan/documents/lighthouse.pdf#page=1) and [Au Sable Light Station drawings](https://www.loc.gov/resource/hhh.mi0225.sheet?st=gallery) | Tower taper, bands, roof profile, keeper’s quarters, and a projecting lantern gallery |

The archive generally considers original government survey drawings and photographs public domain. An individual record can contain material credited to a different source, with its own rights. Record the survey ID, creator credit, and item-level rights before adding archival material to a dataset. [Library of Congress rights advisory](https://wwws.loc.gov/rr/print/res/114_habs.html)

## Machine-readable geometry sources

| Source | Use in Cinderwild |
| --- | --- |
| [3DBAG CityJSON](https://docs.3dbag.nl/en/delivery/cityjson/) | The current geometry corpus. The CC BY 4.0 LoD2.2 surfaces provide footprints, connected building parts, and measured roof geometry. The rasterized profiles omit doors, window openings, and interiors. |
| [Bayerische Vermessungsverwaltung – www.geodaten.bayern.de](https://geodaten.bayern.de/opengeodata/OpenDataDetail.html?pn=lod2) | LoD2 ground and roof surfaces, converted to height, footprint and slope channels under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). |
| [Low Poly City Kit](https://github.com/kayquer/kit-cidade-lowpoly/tree/7936e2e069c0dee5804eff67b023a3f982af415d) | CC0 building meshes projected from GLB files into the original map corpus. |
| [KayKit Medieval Hexagon](https://github.com/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0/tree/84fa4e91af6a88989be7c99e0891cede11f2ca38), [Medieval Village](https://poly.pizza/bundle/Medieval-Village-Pack-NsHhjhlrfY) and [Medieval Voxel Assets](https://felixstrefter.itch.io/medieval-voxel-assets) | CC0 geometry from Kay Lousberg, Quaternius and Felix Muñoz. 24 training and five evaluation buildings. [Historic mix recipe](../blog/building-houses/methods.md#medieval-roofs). |
| [Kenney Fantasy Town Kit](https://kenney.nl/assets/fantasy-town-kit) | Candidate CC0 examples for windows, porch pieces, roof ends, and other fantasy-village details. The meshes represent assembly pieces. |
| [Quaternius Modular Medieval Building Pack](https://quaternius.com/packs/modularmedievalbuildings.html) | Candidate CC0 OBJ meshes for additional medieval wall, roof, and opening shapes. |
| [Dream-Cubed Human](https://huggingface.co/datasets/dream-cubed/DreamCubedHuman) | Research reference for the voxel-learning method. The dataset authors limit reuse to noncommercial research, so the Cinderwild corpus uses different inputs. |

The 3DBAG harvester and screenshot harness are documented in [the diffusion guide](diffusion/README.md#learn-from-measured-footprints-and-roofs).
