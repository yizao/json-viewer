(() => {
    // --- 全局配置 ---  
    let config = { parseKey: 'j', backKey: 'ArrowLeft', modifierKey: 'auto' };
    const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;

    // --- DOM 元素 ---  
    let icon, modal, container, contentArea, tipsArea, tipsTextContainer;
    let historyStack = [];
    let currentSelectedText = '';
    let savedSelectionRanges = [];

    // --- 初始化 ---  
    function init() {
        chrome.storage.sync.get(['parseKey', 'backKey', 'modifierKey'], (items) => {
            if (items.parseKey) config.parseKey = items.parseKey;
            if (items.backKey) config.backKey = items.backKey;
            if (items.modifierKey) config.modifierKey = items.modifierKey;
            initDOM();
        });

        chrome.storage.onChanged.addListener((changes) => {
            if (changes.parseKey) config.parseKey = changes.parseKey.newValue;
            if (changes.backKey) config.backKey = changes.backKey.newValue;
            if (changes.modifierKey) config.modifierKey = changes.modifierKey.newValue;
            updateTipsText();
        });
    }

    function isModifierPressed(e) {
        switch (config.modifierKey) {
            case 'meta': return e.metaKey;
            case 'ctrl': return e.ctrlKey;
            case 'alt': return e.altKey;
            case 'shift': return e.shiftKey;
            case 'auto':
            default:
                return e.metaKey || e.ctrlKey;
        }
    }

    function initDOM() {
        icon = document.createElement('div');
        icon.id = 'json-peeler-icon';
        document.body.appendChild(icon);

        modal = document.createElement('div');
        modal.id = 'json-peeler-modal';
        modal.innerHTML = `  
      <div class="peeler-container">  
        <div class="peeler-header">  
          <span id="peeler-path">JSON Peeler Tree</span>  
          <div class="peeler-tips" id="peeler-tips-text"></div>  
        </div>  
        <div class="peeler-content" id="peeler-content"></div>  
      </div>  
    `;
        document.body.appendChild(modal);

        container = modal.querySelector('.peeler-container');
        contentArea = document.getElementById('peeler-content');
        tipsArea = document.getElementById('peeler-path');
        tipsTextContainer = document.getElementById('peeler-tips-text');

        updateTipsText();

        modal.addEventListener('click', (e) => {
            if (e.target === modal) closeModal();
        });

        // --- 修复点 2：点击下钻逻辑改为读取 dataset ---  
        // --- 修复点 2：点击下钻逻辑改为读取 dataset ---  
        contentArea.addEventListener('click', (e) => {
            if (!isModifierPressed(e)) return;

            if (e.target.classList.contains('json-string')) {
                e.stopPropagation();

                // [修复] 从 data-raw 属性获取原始值，而不是从 innerText 获取显示值  
                // innerText 会丢失转义符，导致 JSON.parse 失败  
                const rawValueEncoded = e.target.dataset.raw;

                if (rawValueEncoded) {
                    try {
                        const actualString = decodeURIComponent(rawValueEncoded);
                        tryParseAndShow(actualString);
                    } catch (err) {
                        showToast("该内容不是有效的 JSON 字符串");
                        console.error(err);
                    }
                }
            }
        });
    }

    function updateTipsText() {
        if (!tipsTextContainer) return;

        let modKeyDisplay = '';
        switch (config.modifierKey) {
            case 'meta': modKeyDisplay = 'Cmd'; break;
            case 'ctrl': modKeyDisplay = 'Ctrl'; break;
            case 'alt': modKeyDisplay = 'Alt'; break;
            case 'shift': modKeyDisplay = 'Shift'; break;
            case 'auto':
            default:
                modKeyDisplay = isMac ? 'Cmd' : 'Ctrl';
        }

        tipsTextContainer.innerHTML = `  
      按住 <span class="key-badge">${modKeyDisplay}</span> 点击字符串下钻 |   
      按 <span class="key-badge">${modKeyDisplay}</span> + <span class="key-badge">${config.backKey === 'ArrowLeft' ? '←' : config.backKey}</span> 返回  
    `;
    }

    // --- DOM 构建 ---  
    function createJsonNode(key, value, isLast = true) {
        const node = document.createElement('div');
        node.className = 'json-node';

        // 1. 处理 Key  
        if (key !== null) {
            const keySpan = document.createElement('span');
            keySpan.className = 'json-key';
            keySpan.textContent = `"${key}": `;
            node.appendChild(keySpan);
        }

        // 2. 处理 Value  
        if (value === null) {
            node.innerHTML += `<span class="json-null">null</span>`;
        } else if (typeof value === 'boolean') {
            node.innerHTML += `<span class="json-boolean">${value}</span>`;
        } else if (typeof value === 'number') {
            node.innerHTML += `<span class="json-number">${value}</span>`;
        } else if (typeof value === 'string') {
            // --- 修复点 1：使用 createElement 并存储原始值 ---  
            const strSpan = document.createElement('span');
            strSpan.className = 'json-string';
            strSpan.innerText = `"${value}"`; // 仅用于显示 (浏览器会自动处理显示的转义)  

            // 关键：使用 encodeURIComponent 保存原始字符串到 data 属性  
            // 这样无论里面有多少层反斜杠，都能原样保存  
            strSpan.dataset.raw = encodeURIComponent(value);

            node.appendChild(strSpan);

        } else if (Array.isArray(value) || typeof value === 'object') {
            const isArray = Array.isArray(value);
            const isEmpty = isArray ? value.length === 0 : Object.keys(value).length === 0;
            const openBracket = isArray ? '[' : '{';
            const closeBracket = isArray ? ']' : '}';
            const size = isArray ? value.length : Object.keys(value).length;
            const previewText = isEmpty ? '' : `<span class="json-preview">$${isArray ? `Array($${size})` : `{...}`}</span>`;

            if (isEmpty) {
                const emptySpan = document.createElement('span');
                emptySpan.className = 'json-separator';
                emptySpan.textContent = `$${openBracket}$${closeBracket}`;
                node.appendChild(emptySpan);
            } else {
                const caret = document.createElement('div');
                caret.className = 'json-caret expanded';
                node.appendChild(caret);

                const header = document.createElement('span');
                header.className = 'json-separator';
                header.innerHTML = `$${openBracket} $${previewText}`;
                node.appendChild(header);

                const childrenContainer = document.createElement('div');
                childrenContainer.className = 'json-children visible';

                const keys = isArray ? value : Object.keys(value);
                const total = isArray ? value.length : keys.length;

                if (isArray) {
                    value.forEach((item, index) => {
                        childrenContainer.appendChild(createJsonNode(null, item, index === total - 1));
                    });
                } else {
                    keys.forEach((k, index) => {
                        childrenContainer.appendChild(createJsonNode(k, value[k], index === total - 1));
                    });
                }
                node.appendChild(childrenContainer);

                const footer = document.createElement('div');
                footer.className = 'json-separator';
                footer.textContent = closeBracket;
                node.appendChild(footer);

                const toggle = () => {
                    const isVisible = childrenContainer.classList.contains('visible');
                    if (isVisible) {
                        childrenContainer.classList.remove('visible');
                        caret.classList.remove('expanded');
                        header.innerHTML = `$${openBracket} <span class="json-preview">...</span> $${closeBracket}`;
                        footer.style.display = 'none';
                    } else {
                        childrenContainer.classList.add('visible');
                        caret.classList.add('expanded');
                        header.innerHTML = `${openBracket}`;
                        footer.style.display = 'block';
                    }
                };

                caret.addEventListener('click', (e) => { e.stopPropagation(); toggle(); });
                header.addEventListener('click', (e) => { e.stopPropagation(); toggle(); });
            }
        }

        // 3. 处理逗号  
        if (!isLast) {
            const comma = document.createElement('span');
            comma.className = 'json-separator';
            comma.textContent = ',';
            if (node.lastChild.tagName === 'DIV' && node.lastChild.textContent.match(/[}\]]$/)) {
                node.lastChild.textContent += ',';
            } else {
                node.appendChild(comma);
            }
        }

        return node;
    }

    function saveSelection() {
        const sel = window.getSelection();
        savedSelectionRanges = [];
        if (sel.rangeCount > 0) {
            for (let i = 0; i < sel.rangeCount; i++) {
                savedSelectionRanges.push(sel.getRangeAt(i).cloneRange());
            }
        }
    }

    function restoreSelection() {
        const sel = window.getSelection();
        sel.removeAllRanges();
        savedSelectionRanges.forEach(range => sel.addRange(range));
    }

    function tryParseAndShow(text) {
        try {
            if (typeof text !== 'string' && typeof text !== 'object') return;

            let parsed = text;
            if (typeof text === 'string') {
                parsed = JSON.parse(text);
            }

            saveSelection(); // 保存选中状态

            historyStack.push(parsed);
            renderView(parsed);

            if (!modal.classList.contains('active')) {
                modal.classList.add('active');
            }

            // 某些操作可能会导致焦点丢失，尝试恢复一次
            setTimeout(restoreSelection, 0);
        } catch (e) {
            console.error(e);
            showToast("无效的 JSON");
        }
    }

    function renderView(data) {
        const level = historyStack.length;
        tipsArea.innerText = `JSON Tree - Level ${level}`;

        contentArea.innerHTML = '';
        const treeContainer = document.createElement('div');
        treeContainer.className = 'json-tree-container';
        treeContainer.appendChild(createJsonNode(null, data, true));
        contentArea.appendChild(treeContainer);
        contentArea.scrollTop = 0;
    }

    function goBack() {
        if (historyStack.length <= 1) {
            closeModal();
            return;
        }
        historyStack.pop();
        const prevData = historyStack[historyStack.length - 1];
        renderView(prevData);
    }

    function closeModal() {
        modal.classList.remove('active');
        historyStack = [];
        contentArea.innerHTML = '';
        if (container) container.classList.remove('mod-active');
        restoreSelection(); // 关闭时恢复选中
    }

    function showToast(msg) {
        const originalText = tipsArea.innerText;
        tipsArea.innerText = `❌ ${msg}`;
        tipsArea.style.color = "#ff6b6b";
        setTimeout(() => {
            tipsArea.innerText = originalText;
            tipsArea.style.color = "#ccc";
        }, 1500);
    }

    // --- 事件监听 ---  

    document.addEventListener('selectionchange', () => {
        const selection = window.getSelection();
        currentSelectedText = selection.toString().trim();
    });

    document.addEventListener('mouseup', (e) => {
        const text = window.getSelection().toString().trim();
        if (!text || modal.classList.contains('active')) {
            icon.style.display = 'none';
            return;
        }
        icon.style.display = 'flex';
        icon.style.left = (e.pageX + 15) + 'px';
        icon.style.top = (e.pageY + 15) + 'px';
    });

    document.addEventListener('keydown', (e) => {
        const isModifier = isModifierPressed(e);

        if (isModifier && modal.classList.contains('active')) {
            container.classList.add('mod-active');
        }

        if (!isModifier) return;

        const pressedKey = e.key.toLowerCase();
        const settingParseKey = config.parseKey.toLowerCase();

        if (pressedKey === settingParseKey) {
            if (currentSelectedText && !modal.classList.contains('active')) {
                tryParseAndShow(currentSelectedText);
                icon.style.display = 'none';
                e.preventDefault();
            }
        }

        if (e.key === config.backKey) {
            if (modal.classList.contains('active')) {
                goBack();
                e.preventDefault();
            }
        }
    });

    document.addEventListener('keyup', (e) => {
        if (e.key === 'Meta' || e.key === 'Control') {
            if (container) container.classList.remove('mod-active');
        }
    });

    window.addEventListener('blur', () => {
        if (container) container.classList.remove('mod-active');
    });

    init();

})();  
