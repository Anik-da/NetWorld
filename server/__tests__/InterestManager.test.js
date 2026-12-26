const InterestManager = require('../src/multiplayer/InterestManager');

describe('InterestManager', () => {
  it('returns subscribers within sync radius', () => {
    const im = new InterestManager({ syncRadius: 10 });
    const Region = require('../src/world/Region').Region;
    const region = new Region({ id: 'r1', name: 'Test', type: 'plaza' });
    region.addUser('mover', { userId: 'm', position: { x: 0, y: 0, z: 0 } });
    region.addUser('near', { userId: 'n', position: { x: 5, y: 0, z: 0 } });
    region.addUser('far', { userId: 'f', position: { x: 50, y: 0, z: 0 } });

    const subs = im.getSubscribers(region, 'mover');
    expect(subs).toEqual(['near']);
  });

  it('excludes the mover from subscribers', () => {
    const im = new InterestManager({ syncRadius: 100 });
    const Region = require('../src/world/Region').Region;
    const region = new Region({ id: 'r2', name: 'Test', type: 'plaza' });
    region.addUser('only', { userId: 'o', position: { x: 0, y: 0, z: 0 } });
    expect(im.getSubscribers(region, 'only')).toEqual([]);
  });

  it('adjustable sync radius', () => {
    const im = new InterestManager({ syncRadius: 5 });
    im.setSyncRadius(100);
    const Region = require('../src/world/Region').Region;
    const region = new Region({ id: 'r3', name: 'Test', type: 'plaza' });
    region.addUser('mover', { userId: 'm', position: { x: 0, y: 0, z: 0 } });
    region.addUser('far', { userId: 'f', position: { x: 50, y: 0, z: 0 } });
    expect(im.getSubscribers(region, 'mover')).toEqual(['far']);
  });
});
