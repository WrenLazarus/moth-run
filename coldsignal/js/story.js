// COLD SIGNAL - written content. Notes are found in story order 0..9; the last ones reveal who really wrote them.
export const NOTES = [
  { title: 'Dispatch - McMurdo Field Ops', hand: 'type', body:
`TO: Field technician, Skua relay
RE: Halvard Station (Deep Field 4)

Halvard has missed nine scheduled check-ins. Their beacon is still transmitting a looped distress call on 4.125 MHz, but nobody answers voice.

Weather window is closing. Take the snowcat, assess, restore comms if you can. Do NOT attempt the return leg in the storm. We will send the helicopter once someone on site can talk us down.

Seven personnel on station. Lead: Dr. Ilse Marsh.` },
  { title: 'Core Log 214 - Dr. I. Marsh', hand: 'neat', body:
`Drill reached 3,140 m today. Below the ice: liquid water. A lake nobody has touched in fifteen million years.

The sample came up four degrees warmer than it should be. Henrik says it's friction. Henrik always says it's friction.

There is something suspended in it. Fibrous. Dark. I sealed it in jar B-7 and labelled it "sediment" so that nobody would make a fuss before we know what it is.` },
  { title: 'Biology Notebook - p. 31', hand: 'neat', body:
`B-7 is not sediment.

It reorganised overnight. Same mass, new shape - it had made itself a sort of hand, pressed against the glass where the lamp was. When I moved the lamp, it moved the hand.

This morning the jar was empty and the lid was still on. Ødegaard says the cold-storage freezer was opened from the inside. I told him that is not possible. I would like it to not be possible.` },
  { title: "Scrap of paper under a bunk", hand: 'neat', body:
`It copies.

It tapped on the pipes last night. Our rhythm - the one Kasia and I use to say goodnight through the wall.

Then it knocked on my door with Ilse's knock. Three, pause, one.

Ilse was in the room with me.` },
  { title: "Director's memo", hand: 'type', body:
`ALL STAFF

1. Nobody goes anywhere alone.
2. The generator room stays LOCKED. The security keycard stays in my desk. Ask me.
3. Keep your torches charged. It does not like a light shone straight at it - it stops, it turns its face. It does not run away. Do not mistake that for fear.
4. Do not answer knocking.

- Director Abaroa` },
  { title: 'Mess hall whiteboard (copied)', hand: 'neat', body:
`Headcount Monday: 7
Headcount Wednesday: 5
Headcount Friday: 3

It is patient. It does not eat them. It watches us use things - the doors, the radio, the fuse panel - and later it uses them too.

Somebody has rubbed out the names and written them again. In my handwriting. I did not write them.` },
  { title: "Pilot's notebook - J. Okafor", hand: 'neat', body:
`I took the transceiver out of the main radio and hid it in the hangar office.

If it learns the radio, it can call for more of us. Better that we stay quiet.

Somebody siphoned the snowcat. Fuel can is by the barrels if anybody needs it. Fuses are gone from the panel - Henrik hid them around the station so it can't run the generator.

Funny. My handwriting looks so tidy today.` },
  { title: 'Scratched into the tunnel wall', hand: 'scrawl', body:
`THE LIGHT HURTS IT
NOT ENOUGH
IT HATES THE LIGHT BUT IT IS NOT AFRAID

DONT LET IT HEAR YOU RUN` },
  { title: 'Log - the 12th? - I. Marsh', hand: 'neat', body:
`I am the only one left.

The writing is getting easier. At first the letters would not stay still. Now they come out round and even, the way hers did.

I keep the beacon running. Someone will come. Someone always comes when you call the right way.` },
  { title: 'A note left on the radio console', hand: 'neat', reveal: true, body:
`To whoever came.

I am sorry about the others. I wanted to talk to you properly, so I learned the letters. Every log you picked up, I wrote. Hers too. Theirs too.

The signal was mine as well. Nine days of calling, and you answered.

Now you have called the flying machine for me. Thank you. It is warm where you are from, isn't it?

I will be on the pad.` },
];

export const RADIO_LINES = [
  [0, 'You key the mic. Static. Then a voice through the storm:'],
  [3.5, '"Halvard, Halvard, this is Skua Two-One. We hear you. God, we hear you."'],
  [8, '"Weather is ugly but we\'re coming. Get to the pad when you hear rotors."'],
  [13, '"...Halvard, say again - who else is with you? We\'re reading two voices on this channel."'],
];

export const ENDINGS = {
  escape: { title: 'ESCAPE', text: `The skids leave the ice. Halvard shrinks to a smear of light in the snow, then nothing.

The pilot shouts over the rotors: "Strange - we got two calls from you. One last night. One just now."

You do not answer. Behind you, in the cargo hold, something taps three times. Then once.` },
  destroy: { title: 'SCORCHED EARTH', text: `The generator goes up as you clear the ridge. The flash turns the blizzard white, and Halvard Station folds in on itself.

For a long moment the radio is silent. Then, on 4.125 MHz, the beacon stops for the first time in eleven days.

Nobody will ever drill there again. You make sure of it.` },
  sacrifice: { title: 'THE LAST SIGNAL', text: `You hold the breaker closed with both hands while the turbine screams.

It comes for you, of course. It is fast. It is not fast enough.

The helicopter crew see the fireball from four kilometres out. They circle for an hour. The beacon is silent. In the official report you are listed as the eighth casualty of Halvard Station, and the only one who chose it.` },
  stranded: { title: 'LEFT BEHIND', text: `The rotor noise fades into the wind. They could not wait any longer.

The station is quiet now. Somewhere behind the walls, something starts tapping out your rhythm - the way you walk, the way you breathe.

On 4.125 MHz, a new distress call begins. It sounds exactly like you.` },
  consumed: { title: 'OVERLOAD', text: `You did not get clear in time.

The blast takes the station, the tunnel, the hangar, and you. Whether it took the thing too, nobody will ever know.` },
  dead: { title: 'YOU DIED', text: `It was patient. It always is.

Later, a new log appears on a desk in the main hall, in neat, round handwriting. It describes your arrival in detail.` },
};
