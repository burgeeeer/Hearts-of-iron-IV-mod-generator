(function () {
    const get = id => document.getElementById(id);
    const mobile = window.matchMedia('(max-width: 768px)');
    const sectionMenu = document.querySelector('.studio-contents');
    const navigation = [...document.querySelectorAll('.studio-section-nav a')];
    let currentMode = 'general';

    function updateLanguage() {
        const ru = window.currentLang === 'russian';
        for (const text of document.querySelectorAll('[data-studio-en]')) {
            text.textContent = ru ? text.dataset.studioRu : text.dataset.studioEn;
        }
        get('studio-workspace-name').textContent = currentMode === 'general'
            ? (ru ? 'Страны и марионетки' : 'Countries and puppets')
            : (ru ? 'Формируемые нации' : 'Formable nations');
        get('studio-workspace-description').textContent = currentMode === 'general'
            ? (ru ? 'Меняйте названия, флаги и оформление территорий.' : 'Edit names, flags and territory labels.')
            : (ru ? 'Настройте страну, условия её создания и эффекты решения.' : 'Set up a nation, its formation requirements and decision effects.');

        const dark = document.documentElement.dataset.theme === 'dark';
        const themeLabel = dark ? (ru ? 'Светлая тема' : 'Light theme') : (ru ? 'Тёмная тема' : 'Dark theme');
        get('themeToggleText').textContent = themeLabel;
        get('themeToggleBtn').setAttribute('aria-label', themeLabel);
        get('themeToggleBtn').title = themeLabel;
    }

    function updateNavigation() {
        const currentNav = get('sub-nav-' + currentMode);
        const selected = navigation.find(link => link.parentElement === currentNav && link.hash === location.hash)
            || currentNav.querySelector('a');
        for (const link of navigation) {
            if (link === selected) link.setAttribute('aria-current', 'location');
            else link.removeAttribute('aria-current');
        }
    }

    function switchStudioMode(mode, preserveHash = false) {
        currentMode = mode;
        const general = mode === 'general';
        for (const [name, active] of [['general', general], ['cosmetic', !general]]) {
            get('view-' + name + '-mod').hidden = !active;
            get('sub-nav-' + name).hidden = !active;
            const button = get(name === 'general' ? 'btnModeGeneral' : 'btnModeCosmetic');
            button.classList.toggle('active', active);
            button.setAttribute('aria-pressed', String(active));
        }
        if (!preserveHash) history.replaceState(null, '', location.pathname + location.search);
        if (!general) window.CosmeticCreator.onActivate();
        try { localStorage.setItem('hoi4_studio_mode', mode); } catch (_) { /* Private browsing */ }
        updateLanguage();
        updateNavigation();
        if (!preserveHash) window.scrollTo(0, 0);
    }

    window.switchStudioMode = switchStudioMode;
    window.updateStudioLanguage = updateLanguage;
    window.toggleTheme = function () {
        const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
        document.documentElement.dataset.theme = theme;
        try { localStorage.setItem('hoi4_theme', theme); } catch (_) { /* Private browsing */ }
        updateLanguage();
    };

    window.openPuppetBulkSection = function () {
        get('puppet-bulk-section').classList.remove('collapsed');
    };

    const filePicker = get('studio-file');
    const fileContent = get('studio-file-content');
    const copyFile = get('studio-copy-file');
    const textFile = /\.(mod|txt|ya?ml|gfx|json|md)$/i;
    let previewArchive;

    async function showSelectedFile() {
        const archive = previewArchive;
        const path = filePicker.value;
        const entry = archive.file(path);
        if (!entry) return;
        const isText = textFile.test(path);
        copyFile.disabled = true;
        const file = await entry.async(isText ? 'string' : 'uint8array');
        if (archive !== previewArchive || path !== filePicker.value) return;
        const binaryLabel = window.currentLang === 'russian' ? 'Двоичный файл, байт: ' : 'Binary file, bytes: ';
        fileContent.textContent = isText ? file.replace(/^\uFEFF/, '') : binaryLabel + file.byteLength;
        copyFile.disabled = !isText;
    }

    window.showModPreview = async function (zip) {
        previewArchive = zip;
        const files = Object.values(zip.files).filter(file => !file.dir).map(file => file.name);
        files.sort((first, second) => first.split('/').length - second.split('/').length || first.localeCompare(second));
        filePicker.replaceChildren(...files.map(path => new Option(path, path)));
        get('studio-preview-empty').hidden = true;
        get('studio-preview').hidden = false;
        await showSelectedFile();
    };

    filePicker.addEventListener('change', showSelectedFile);
    copyFile.addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText(fileContent.textContent);
            window.showToast(window.currentLang === 'russian' ? 'Скопировано' : 'Copied');
        } catch (_) {
            const selection = window.getSelection();
            const range = document.createRange();
            range.selectNodeContents(fileContent);
            selection.removeAllRanges();
            selection.addRange(range);
            window.showToast(window.currentLang === 'russian' ? 'Код выделен. Нажмите Ctrl+C.' : 'Code selected. Press Ctrl+C.');
        }
    });

    function openSection(hash) {
        const section = get(hash.slice(1));
        if (!section) return;
        for (const view of [get('view-general-mod'), get('view-cosmetic-mod')]) {
            if (view.hidden && view.contains(section)) {
                switchStudioMode(view.id === 'view-general-mod' ? 'general' : 'cosmetic', true);
            }
        }
        section.classList.remove('collapsed');
    }

    document.addEventListener('click', event => {
        const link = event.target.closest('.studio-section-nav a, .studio-export-link');
        if (!link) return;
        openSection(link.hash);
        if (mobile.matches) sectionMenu.open = false;
    });

    window.addEventListener('hashchange', () => {
        openSection(location.hash);
        updateNavigation();
    });

    mobile.addEventListener('change', event => { sectionMenu.open = !event.matches; });
    document.addEventListener('DOMContentLoaded', () => {
        sectionMenu.open = !mobile.matches;
        let savedMode;
        try { savedMode = localStorage.getItem('hoi4_studio_mode'); } catch (_) { /* Private browsing */ }
        window.CosmeticCreator.init(window.currentLang === 'english' ? 'en' : 'ru');
        switchStudioMode(savedMode === 'cosmetic' ? 'cosmetic' : 'general', true);
        openSection(location.hash);
        window.updateUnifiedSummaryText();
    });

    for (const eventName of ['dragover', 'dragleave', 'drop']) {
        document.addEventListener(eventName, event => {
            const target = event.target.closest('.flag-preview-container');
            if (!target) return;
            event.preventDefault();
            target.classList.toggle('drag-active', eventName === 'dragover');
            if (eventName !== 'drop') return;
            const file = event.dataTransfer.files[0];
            const input = target.querySelector('input[type="file"]');
            if (!input || !file?.type.startsWith('image/')) return;
            const transfer = new DataTransfer();
            transfer.items.add(file);
            input.files = transfer.files;
            input.dispatchEvent(new Event('change', { bubbles: true }));
        });
    }
})();
