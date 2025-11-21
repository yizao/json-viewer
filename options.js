// 默认设置  
const defaultSettings = {
    parseKey: 'j',
    backKey: 'ArrowLeft',
    modifierKey: 'auto'
};

// 加载设置  
function restore_options() {
    chrome.storage.sync.get(defaultSettings, (items) => {
        document.getElementById('parseKey').value = items.parseKey;
        document.getElementById('backKey').value = items.backKey;
        document.getElementById('modifierKey').value = items.modifierKey;
    });
}

// 保存设置  
function save_options() {
    const parseKey = document.getElementById('parseKey').value;
    const backKey = document.getElementById('backKey').value;
    const modifierKey = document.getElementById('modifierKey').value;

    chrome.storage.sync.set({
        parseKey: parseKey,
        backKey: backKey,
        modifierKey: modifierKey
    }, () => {
        const status = document.getElementById('status');
        status.textContent = '设置已保存!';
        setTimeout(() => {
            status.textContent = '';
        }, 1500);
    });
}

// 按键捕获逻辑  
function handleKeyCapture(e) {
    e.preventDefault();
    // 忽略单独的修饰键 (Shift, Ctrl, Alt, Meta)  
    if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;

    // 将捕获到的键名填入输入框  
    this.value = e.key;
}

// 修饰键捕获逻辑
function handleModifierKeyCapture(e) {
    e.preventDefault();

    // 按 Backspace 或 Delete 重置为 auto
    if (e.key === 'Backspace' || e.key === 'Delete') {
        this.value = 'auto';
        return;
    }

    // 只接受修饰键
    if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) {
        let val = e.key.toLowerCase();
        // 统一映射 Control -> ctrl
        if (val === 'control') val = 'ctrl';
        this.value = val;
    }
}

document.addEventListener('DOMContentLoaded', restore_options);
document.getElementById('saveBtn').addEventListener('click', save_options);

// 为输入框绑定按键监听  
document.getElementById('parseKey').addEventListener('keydown', handleKeyCapture);
document.getElementById('backKey').addEventListener('keydown', handleKeyCapture);
document.getElementById('modifierKey').addEventListener('keydown', handleModifierKeyCapture);  
