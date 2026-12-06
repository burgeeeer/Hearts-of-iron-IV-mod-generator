(function (root) {
    'use strict';

    const countryTag = /^[A-Z][A-Z0-9]{2}$/;
    const cosmeticTag = /^[A-Z][A-Z0-9_]*$/;
    const positiveId = /^[1-9]\d*$/;

    function checkScript(text) {
        let depth = 0;
        let quoted = false;
        let comment = false;
        for (let i = 0; i < text.length; i++) {
            const char = text[i];
            if (comment) {
                if (char === '\n') comment = false;
            } else if (quoted) {
                if (char === '\\') i++;
                else if (char === '"') quoted = false;
            } else if (char === '"') quoted = true;
            else if (char === '#') comment = true;
            else if (char === '{') depth++;
            else if (char === '}' && --depth < 0) return false;
        }
        return depth === 0 && !quoted;
    }

    function countryCondition(tag) {
        const terms = [`has_cosmetic_tag = ${tag}`];
        if (countryTag.test(tag)) terms.unshift(`tag = ${tag}`, `original_tag = ${tag}`);
        if (tag === 'EUR') terms.push('has_cosmetic_tag = EUR_UNIFIED');
        if (tag === 'EUR_UNIFIED') terms.push('has_cosmetic_tag = EUR');
        return terms.length === 1 ? terms[0] : `OR = { ${terms.join(' ')} }`;
    }

    function compilePuppets(rules, slug) {
        const groups = new Map();
        for (const { tag, overlord } of rules) {
            if (!groups.has(tag)) groups.set(tag, new Set());
            groups.get(tag).add(overlord);
        }
        if (!groups.size) return null;

        const prefix = 'hoi4studio_' + slug.toLowerCase().replace(/-/g, '_') + '_puppet';
        const updates = [];
        const startup = [];
        const daily = [];
        const event = [];
        for (const [tag, overlords] of groups) {
            const effect = prefix + '_' + tag.toLowerCase();
            const names = [...overlords].sort((first, second) => second.length - first.length);
            const branches = names.map((overlord, index) => {
                const name = tag + '_' + overlord;
                return `    ${index === 0 ? 'if' : 'else_if'} = {
        limit = { is_subject = yes OVERLORD = { ${countryCondition(overlord)} } }
        if = {
            limit = { NOT = { has_cosmetic_tag = ${name} } }
            set_cosmetic_tag = ${name}
        }
    }`;
            });
            const generatedTags = names.map(overlord => `has_cosmetic_tag = ${tag}_${overlord}`).join(' ');
            branches.push(`    else_if = {
        limit = { OR = { ${generatedTags} } }
        drop_cosmetic_tag = yes
    }`);
            updates.push(`${effect} = {\n${branches.join('\n')}\n}`);
            startup.push(`            ${tag} = { ${effect} = yes }`);
            daily.push(`    on_daily_${tag} = { effect = { ${effect} = yes } }`);
            event.push(`            if = { limit = { original_tag = ${tag} } ${effect} = yes }`);
        }

        updates.push(`${prefix} = {\n${event.map(line => line.slice(8)).join('\n')}\n}`);
        return {
            onActions: `on_actions = {
    on_puppet = { effect = { ROOT = { ${prefix} = yes } } }
    on_release_as_puppet = { effect = { ROOT = { ${prefix} = yes } } }
    on_startup = {
        effect = {
${startup.join('\n')}
        }
    }
${daily.join('\n')}
}
`,
            scriptedEffects: updates.join('\n\n') + '\n'
        };
    }

    function compileRenames(states, cities, slug) {
        const byState = new Map();
        for (const rule of [...states, ...cities]) {
            if (!byState.has(rule.stateId)) byState.set(rule.stateId, []);
            byState.get(rule.stateId).push(rule);
        }
        if (!byState.size) return null;

        const prefix = 'hoi4studio_' + slug.toLowerCase().replace(/-/g, '_') + '_rename_';
        const onStartup = [];
        const onControlChanged = [];
        const scriptedEffects = [];
        for (const [stateId, rules] of [...byState].sort(([first], [second]) => first - second)) {
            const effect = prefix + stateId;
            onStartup.push(`            ${stateId} = { ${effect} = yes }`);
            onControlChanged.push(`            if = {\n                limit = { FROM.FROM = { state = ${stateId} } }\n                FROM.FROM = { ${effect} = yes }\n            }`);

            const targets = new Map();
            for (const rule of rules) {
                const key = rule.provinceId || 'state';
                if (!targets.has(key)) targets.set(key, []);
                targets.get(key).push(rule.controllerTag);
            }

            const blocks = [];
            for (const [target, tags] of targets) {
                const isState = target === 'state';
                const marker = effect + '_' + target;
                const branch = tags.map((tag, index) => {
                    const key = isState ? `${tag}_STATE_${stateId}` : `${tag}_VICTORY_POINTS_${target}`;
                    const rename = isState ? `set_state_name = ${key}` : `set_province_name = { id = ${target} name = ${key} }`;
                    return `    ${index === 0 ? 'if' : 'else_if'} = {\n        limit = { controller = { ${countryCondition(tag)} } }\n        ${rename}\n        set_state_flag = ${marker}\n    }`;
                });
                const reset = isState ? 'reset_state_name = yes' : `reset_province_name = ${target}`;
                blocks.push(...branch, `    else_if = {\n        limit = { has_state_flag = ${marker} }\n        ${reset}\n        clr_state_flag = ${marker}\n    }`);
            }
            scriptedEffects.push(`${effect} = {\n${blocks.join('\n')}\n}\n`);
        }

        return {
            onActions: `on_actions = {\n    on_startup = {\n        effect = {\n${onStartup.join('\n')}\n        }\n    }\n    on_state_control_changed = {\n        effect = {\n${onControlChanged.join('\n')}\n        }\n    }\n}\n`,
            scriptedEffects: scriptedEffects.join('\n')
        };
    }

    const api = { countryTag, cosmeticTag, positiveId, checkScript, compilePuppets, compileRenames };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.ModScript = api;
})(globalThis);
