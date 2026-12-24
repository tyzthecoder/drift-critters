// The club's own paperwork: what everybody is like, their race number and their livery (two inks).
// Only for the menus. Stats, prices and ids live in roster.js.
export const FILES = {
  cat: { number: '7', ink: '#f07a1f', second: '#1f8a86', role: 'Club cat',
    file: [['Runs on', 'Fish fingers, stone cold'], ['Before a race', 'Pushes one thing off the workbench'], ['On the radio', '“What does this button do?”']] },
  dog: { number: '12', ink: '#d99a17', second: '#7a4326', role: 'Endurance, mostly asleep',
    file: [['Runs on', 'Second breakfasts'], ['Before a race', 'Lies down. Is woken for the start'], ['On the radio', 'Snoring, then “huh, did we win?”']] },
  skeleton: { number: '13', ink: '#7657c2', second: '#efe6cf', role: 'Drift department',
    file: [['Runs on', 'Nothing. Goes straight through'], ['Before a race', 'Counts his ribs. Counts again'], ['On the radio', 'Clattering']] },
  elf: { number: '10', ink: '#2f8f5b', second: '#e8702e', role: 'Chief mechanic',
    file: [['Runs on', 'Black coffee from an oil can'], ['Before a race', 'Looks for the 10 mm socket'], ['On the radio', '“That noise is normal.”']] },
  toucan: { number: '23', ink: '#3d63cf', second: '#f2c230', role: 'Starts specialist',
    file: [['Runs on', 'Vending machine noodles'], ['Before a race', 'One headphone in, no eye contact'], ['On the radio', '“…yeah.”']] },
  sloth: { number: '40', ink: '#5b8c37', second: '#8a63c4', role: 'Sunday driver, all week',
    file: [['Runs on', 'One leaf. Lasts him a season'], ['Before a race', 'Set off for the grid on Tuesday'], ['On the radio', '“Gooo…” (still talking)']] },
  frog: { number: '1', ink: '#d8342c', second: '#4a4f63', role: 'Self-appointed number one',
    file: [['Runs on', 'Raw eggs and compliments'], ['Before a race', 'Signs autographs nobody asked for'], ['On the radio', '“Did you see that? Tell me you saw that.”']] },
  otter: { number: '51', ink: '#6fb62a', second: '#6d4aa8', role: 'Long-distance visitor',
    file: [['Runs on', 'Moonlight and cheese puffs'], ['Before a race', 'Phones home. Reverses the charges'], ['On the radio', '“Your gravity is adorable.”']] },
  starsky: { number: '75', ink: '#c4841f', second: '#3a2a24', role: 'The cousin',
    file: [['Runs on', 'Spite, and good tuna'], ['Before a race', 'Stares at the first corner until it blinks'], ['On the radio', 'Purring. It is not a friendly purr']] },
  merlor: { number: '0', ink: '#3f55c0', second: '#7fd8f0', role: 'Honorary president',
    file: [['Runs on', 'Tea brewed in the last century'], ['Before a race', 'Reads the tyres like tea leaves'], ['On the radio', '“Turn left, Bernard.” Nobody is Bernard']] },
};
export const fileOf = (id) => FILES[id] ?? FILES.cat;
// what you can read on somebody's colour: ink on the light ones, white on the dark ones
export const onInk = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return r * .3 + g * .59 + b * .11 > 122 ? '#2a1a2e' : '#fff3ea'; };
// everything css needs to dress something in somebody's colours
export const wear = (box, id) => { const { ink, second } = fileOf(id); box.style.setProperty('--livery', ink); box.style.setProperty('--livery-2', second); box.style.setProperty('--on-livery', onInk(ink)); };
