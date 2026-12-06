const assert = require('node:assert/strict');
const test = require('node:test');
const { checkScript, compilePuppets, compileRenames } = require('../mod-script.js');

test('Paradox fragments ignore comments and quoted braces', () => {
    assert.equal(checkScript('if = { log = "a \\"quoted }\\"" # }\n}'), true);
    assert.equal(checkScript('if = { limit = { always = yes }'), false);
    assert.equal(checkScript('log = "unterminated'), false);
    assert.equal(checkScript('} if = {'), false);
});

test('puppet rules share scripted effects and deduplicate an overlord', () => {
    const rules = [
        { tag: 'POL', overlord: 'EUR' },
        { tag: 'POL', overlord: 'EUR_UNIFIED' },
        { tag: 'POL', overlord: 'EUR_UNIFIED' },
        { tag: 'CZE', overlord: 'GER' }
    ];
    const { onActions, scriptedEffects } = compilePuppets(rules, 'Example-Mod');
    assert.ok(checkScript(onActions));
    assert.ok(checkScript(scriptedEffects));
    assert.match(onActions, /on_startup|on_puppet|on_release_as_puppet/);
    assert.match(onActions, /on_daily_POL = \{ effect = \{ hoi4studio_example_mod_puppet_pol = yes/);
    assert.match(onActions, /on_daily_CZE/);
    assert.equal((scriptedEffects.match(/set_cosmetic_tag = POL_EUR_UNIFIED/g) || []).length, 1);
    assert.doesNotMatch(scriptedEffects, /^\s*(?:original_)?tag = EUR_UNIFIED/m);
    assert.ok(scriptedEffects.indexOf('set_cosmetic_tag = POL_EUR_UNIFIED') < scriptedEffects.indexOf('set_cosmetic_tag = POL_EUR\n'));
});

test('state and province names update at start and only reset after an applied rename', () => {
    const states = [{ stateId: '10', controllerTag: 'POL' }];
    const cities = [
        { stateId: '10', provinceId: '3544', controllerTag: 'POL' },
        { stateId: '10', provinceId: '3544', controllerTag: 'EUR_UNIFIED' }
    ];
    const { onActions, scriptedEffects } = compileRenames(states, cities, 'test');
    assert.ok(checkScript(onActions));
    assert.ok(checkScript(scriptedEffects));
    assert.match(onActions, /on_startup[\s\S]*10 = \{ hoi4studio_test_rename_10 = yes/);
    assert.match(onActions, /on_state_control_changed[\s\S]*FROM\.FROM = \{ hoi4studio_test_rename_10 = yes/);
    assert.match(scriptedEffects, /controller = \{ has_cosmetic_tag|controller = \{ OR/);
    assert.equal((scriptedEffects.match(/reset_province_name = 3544/g) || []).length, 1);
    assert.match(scriptedEffects, /limit = \{ has_state_flag = hoi4studio_test_rename_10_3544 \}\s+reset_province_name = 3544/);
});
