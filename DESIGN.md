# Design: Readback
- First screen's job: a person posting a public notice sees, in 10 seconds, that a signed "$12" can come out as "$22", and that Readback stops it.
- Main action: "Sign it and read it back" → each line shows the signing, what IRIS 5 read, and Confirmed or Held.
- Physical metaphor: a yellow public notice sheet with inspection stamps.
- Reference: US highway and transit notice signs (Highway Gothic lineage, black on yellow, one fact per line).
- Colours: #FFCD00 notice, #111111 ink, #ECEFF1 wall, #0B6B3A confirmed, #B3121D held.
- Type: Overpass (from Highway Gothic) for everything; Overpass Mono for facts being compared.
- Screenshot moment: the "$12" sheet with two signers, one stamped HELD "$22", one stamped CONFIRMED "$12".
- States: signing, reading, confirmed, held, pulled by a reader, error, phone.
- Rules: no information by sound or by colour alone; short sentences, because English is a second language for many Deaf readers; videos never autoplay with reduced motion.

```json ui-check
{"steps":[{"click":"role=button[name=\"Sign it and read it back\"]"}],"expect":{"selector":"#result .line"}}
```
