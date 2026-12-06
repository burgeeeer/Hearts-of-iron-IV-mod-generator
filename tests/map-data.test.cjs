const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

test('the two Georgias and Tennessee use their own game state metadata', () => {
    const window = {};
    const root = path.resolve(__dirname, '..');
    for (const file of ['assets/hoi4_map_data.js', 'hoi4_states_data.js']) {
        vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), { window });
    }
    const paths = window.HOI4_MAP_SVG_STRING.match(/<path\b[^>]*>/g);
    for (const [mapId, stateId] of [['Georgia', 231], ['Georgia_US', 365], ['Tennessee', 368]]) {
        const state = window.HOI4_STATES_DB.find(record => record.id === stateId);
        const shape = paths.find(element => element.includes(' id="' + mapId + '"'));
        for (const [key, value] of [['state-id', stateId], ['tag', state.tag], ['ru', state.ru], ['en', state.en]]) {
            assert.ok(shape?.includes(' data-' + key + '="' + value + '"'), mapId + ' must have the correct ' + key);
        }
        assert.equal(paths.filter(element => element.includes(' data-state-id="' + stateId + '"')).length, 1);
    }
});
