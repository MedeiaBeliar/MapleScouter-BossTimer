// ==UserScript==
// @name         환산주스탯 보스컷 예상 클리어 시간
// @namespace    local.maplescouter
// @version      1.6.0
// @homepageURL  https://github.com/MedeiaBeliar/MapleScouter-BossTimer
// @supportURL   https://github.com/MedeiaBeliar/MapleScouter-BossTimer/issues
// @updateURL    https://raw.githubusercontent.com/MedeiaBeliar/MapleScouter-BossTimer/main/MapleScouter_BossTime.user.js
// @downloadURL  https://raw.githubusercontent.com/MedeiaBeliar/MapleScouter-BossTimer/main/MapleScouter_BossTime.user.js
// @description  보스컷 카드의 배율 아래에 적용 중인 보스 시간 기준 예상 소요 시간을 표시합니다.
// @match        https://maplescouter.com/ko/*
// @match        https://www.maplescouter.com/ko/*
// @run-at       document-idle
// @noframes
// @sandbox      raw
// @grant        none
// ==/UserScript==

(() => {
    'use strict';

    const defaultMinutes = 20;
    const label = 'data-msc-boss-time';
    const style = document.createElement('style');
    style.textContent = `
        [${label}] {
            text-align: center;
        }
        /* 원본 정수는 사이트가 갱신할 수 있도록 두고 표시만 바꾼다. */
        [data-msc-rate] {
            font-size: 0 !important;
            line-height: 0;
        }
        [data-msc-rate]::before {
            content: attr(data-msc-rate);
            display: block;
            font-size: var(--msc-rate-size);
            line-height: 1rem;
            white-space: nowrap;
            letter-spacing: -0.04em;
        }
        [${label}]:not(:has(> [data-msc-tip], + [data-msc-party]))::after {
            content: attr(${label});
            margin-top: 3px;
        }
        [data-msc-tip] {
            cursor: help;
            display: block;
            width: max-content;
            margin: 3px auto 0;
        }
        [${label}] > span[data-msc-tip] {
            font: inherit !important;
        }
        [data-msc-party] {
            margin-top: -1px;
            line-height: 1.4;
        }
        [data-msc-tip]::after {
            content: attr(data-msc-time);
        }
        [${label}]::after, [data-msc-tip]::after {
            display: block;
            font-size: 0.95em;
            line-height: 1.4;
            white-space: nowrap;
            letter-spacing: -0.03em;
            font-variant-numeric: tabular-nums;
        }
        .msc-time-popover::after {
            content: "";
            position: absolute;
            left: var(--msc-arrow);
            bottom: -3px;
            width: 10px;
            height: 10px;
            border-radius: 2px;
            background: inherit;
            transform: translateX(-50%) rotate(45deg);
            z-index: -1;
        }
        .msc-time-popover[data-side="bottom"]::after {
            top: -3px;
            bottom: auto;
        }
        [data-msc-help] {
            display: inline-flex;
            align-items: center;
            gap: 2px;
        }
        @media (max-width: 390px) {
            [data-msc-settings] > div:last-child { flex-wrap: wrap; }
            [data-msc-settings] input { flex: 1 1 5rem; }
            [data-msc-settings] [aria-live] { width: 100%; }
        }`;
    document.head.append(style);

    const storageKey = 'msc.bossTime.referencePercent';
    let reference = 100;
    try {
        const saved = Number(localStorage.getItem(storageKey));
        if (saved >= 90 && saved <= 150) reference = saved;
    } catch { /* 저장소가 차단된 경우 현재 페이지에서만 적용 */ }

    function mountSettings(status) {
        const controls = status.parentElement;
        const original = controls.parentElement;
        const heading = original.firstElementChild;
        if (!heading?.textContent.includes('보스 시간') || !controls.querySelector('input')) return;
        if (original.nextElementSibling?.hasAttribute('data-msc-settings')) return;
        document.querySelector('[data-msc-settings]')?.remove();

        // 사이트의 레이아웃과 테마 클래스만 재사용한다.
        const panel = document.createElement('div');
        panel.dataset.mscSettings = '';
        panel.className = original.className;
        const labels = document.createElement('div');
        labels.className = heading.className;
        const label = document.createElement('label');
        label.className = heading.firstElementChild.className;
        label.htmlFor = 'msc-reference';
        label.textContent = '기준 배율 (%)';
        const help = document.createElement('button');
        help.type = 'button';
        help.className = 'text-outline-red-primary text-xs font-medium';
        help.textContent = '기능 설명 (필독)';
        const icon = heading.querySelector('button svg');
        if (icon) help.append(icon.cloneNode(true));
        help.dataset.mscHelp = '90%부터 150%까지 설정할 수 있습니다.\n기준 배율을 150%로 설정하면 보스 시간 20분에서\n환산 150%는 20분, 환산 100%는 30분으로 계산됩니다.\n사이트의 배율과 판정은 바뀌지 않습니다.';
        help.addEventListener('focus', () => showTip(help));
        help.addEventListener('blur', hideTip);
        help.addEventListener('click', () => showTip(help));
        help.addEventListener('keydown', e => { if (e.key === 'Escape') hideTip(); });
        labels.append(label, help);

        const fields = document.createElement('div');
        fields.className = controls.className;
        const input = document.createElement('input');
        input.className = controls.querySelector('input').className;
        input.style.minWidth = '4rem';
        Object.assign(input, { id: label.htmlFor, type: 'number', min: '90', max: '150',
            step: 'any', required: true, inputMode: 'decimal', value: String(reference) });
        const button = document.createElement('button');
        button.type = 'button';
        button.className = controls.querySelector('button')?.className || '';
        button.textContent = '적용';
        const current = document.createElement('span');
        current.className = status.className;
        current.style.flexShrink = '0';
        current.setAttribute('aria-live', 'polite');
        const refresh = () => { current.textContent = `적용 중인 기준 배율 : ${reference}%`; };
        refresh();
        function apply() {
            if (!input.reportValidity()) return;
            reference = input.valueAsNumber;
            try { localStorage.setItem(storageKey, String(reference)); } catch { /* 메모리에서 유지 */ }
            refresh();
            update();
        }
        button.addEventListener('click', apply);
        input.addEventListener('keydown', e => {
            if (e.key === 'Enter' && !e.isComposing) {
                e.preventDefault();
                e.stopPropagation();
                apply();
            }
        });
        fields.append(input, button, current);
        panel.append(labels, fields);
        original.after(panel);
    }

    function appliedMinutes() {
        for (const span of document.querySelectorAll('span')) {
            const match = span.textContent.match(/^\s*적용\s*중인\s*보스\s*시간\s*[:：]\s*(\d+(?:\.\d+)?)\s*분\s*$/);
            if (match && Number(match[1]) > 0) {
                mountSettings(span);
                return Number(match[1]);
            }
        }
        return defaultMinutes;
    }

    function estimate(minutes, percent, lucid) {
        if (lucid) return `3페 ${Math.round(40 * reference / percent)}초`;
        const seconds = Math.round(minutes * 60 * reference / percent);
        return `${Math.floor(seconds / 60)}분 ${String(seconds % 60).padStart(2, '0')}초`;
    }

    function partyTooltip(minutes, percent, party, approximate) {
        if (!(percent > 0)) return '유효한 파티 배율을 확인할 수 없습니다.';
        const counts = party ? [1, 2, 3] : [1, 2];
        const lines = counts.map(count => {
            const rate = party ? percent * count / 3 : percent * count;
            const name = count === 1 ? '솔플 예상 시간' : `${count}인 기준`;
            return `${name} ${estimate(minutes, rate, false)}${rate < reference ? ' (제한 시간 초과)' : ''}`;
        });
        if (approximate) lines.push('(카드 근삿값)');
        return lines.join('\n');
    }

    // 카드의 overflow:hidden에 잘리지 않도록 툴팁은 본문에 따로 둔다.
    const tip = document.createElement('div');
    tip.setAttribute('role', 'tooltip');
    tip.className = 'msc-time-popover bg-popover text-popover-foreground rounded-md px-3 py-1.5 text-xs text-balance animate-in fade-in-0 zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=top]:slide-in-from-bottom-2';
    tip.style.cssText = `
        position:fixed; z-index:2147483647; pointer-events:none;
        white-space:pre-line; text-align:center;
        width:max-content; max-width:calc(100vw - 16px); box-sizing:border-box;`;
    let activeTime = null;
    function hideTip() {
        activeTime = null;
        tip.remove();
    }
    function showTip(target) {
        activeTime = target;
        const text = target.dataset.mscTip ?? target.dataset.mscHelp;
        if (tip.textContent !== text) tip.textContent = text;
        if (!tip.isConnected) document.body.append(tip);
        const rect = target.getBoundingClientRect();
        const center = rect.left + rect.width / 2;
        const left = Math.max(8, Math.min(center - tip.offsetWidth / 2, innerWidth - tip.offsetWidth - 8));
        const arrow = Math.max(10, Math.min(center - left, tip.offsetWidth - 10));
        const above = rect.top >= tip.offsetHeight + 18;
        tip.dataset.side = above ? 'top' : 'bottom';
        tip.style.setProperty('--msc-arrow', arrow + 'px');
        tip.style.transformOrigin = `${arrow}px ${above ? 'bottom' : 'top'}`;
        tip.style.left = left + 'px';
        tip.style.top = (above ? rect.top - tip.offsetHeight - 10 : rect.bottom + 10) + 'px';
    }
    document.addEventListener('mouseover', event => {
        const target = event.target.closest('[data-msc-tip], [data-msc-help]');
        if (target && target !== activeTime) showTip(target);
    });
    document.addEventListener('mouseout', event => {
        if (activeTime && !activeTime.contains(event.relatedTarget)) hideTip();
    });
    window.addEventListener('scroll', hideTip, true);
    window.addEventListener('resize', hideTip);
    window.addEventListener('blur', hideTip);

    // 툴팁이 닫혀 있어도 React 요소의 children에는 내용이 남아 있다.
    // 해당 배율의 형제 요소만 읽고 컴포넌트 함수는 실행하지 않는다.
    function childText(node, depth = 0) {
        if (depth > 8 || node == null) return '';
        if (typeof node === 'string' || typeof node === 'number') return String(node);
        if (Array.isArray(node)) return node.map(v => childText(v, depth + 1)).join('');
        return childText(node.props?.children, depth + 1);
    }

    function parseParty(text) {
        const match = text.trim().match(/^(?:\[파티\]\s*)?([\d,]+(?:\.\d+)?)\s*%$/);
        return match ? Number(match[1].replaceAll(',', '')) : undefined;
    }

    function currentFiber(row) {
        const key = Object.keys(row).find(k => k.startsWith('__reactFiber$'));
        let fiber = key && row[key];
        // React는 렌더링마다 현재 트리와 이전 트리를 교대로 사용한다.
        if (fiber?.alternate) {
            let root = fiber;
            while (root.return) root = root.return;
            if (root.stateNode?.current === root.alternate) fiber = fiber.alternate;
        }
        return fiber;
    }

    function partyRate(row) {
        const id = row.getAttribute('aria-describedby');
        const open = id && document.getElementById(id);
        if (open) {
            const rate = parseParty(open.textContent);
            if (rate !== undefined) return rate;
        }
        let fiber = currentFiber(row);
        for (let i = 0; fiber && i < 32; i++, fiber = fiber.return) {
            if (fiber.stateNode === row.parentElement) break;
            const children = fiber.memoizedProps?.children;
            if (!Array.isArray(children) || children.length !== 2) continue;
            const [trigger, content] = children;
            if (!trigger?.props || !content?.props) continue;
            if (childText(trigger).trim() !== row.textContent.trim()) continue;
            const rate = parseParty(childText(content));
            if (rate !== undefined) return rate;
        }
        return undefined;
    }

    // 내 기준보기에서 익스트림 스우가 생략되면 전체 보기 순서를 기준으로 판단한다.
    const highBosses = new Set([
        'extreme_bardrix', 'extreme_limbo', 'hard_jupiter', 'extreme_kaling',
        'extreme_adversary', 'extreme_kalos', 'destiny_bardrix', 'hard_bardrix',
        'hard_bellona', 'destiny_limbo', 'hard_limbo', 'hard_maleficStar',
        'normal_jupiter', 'destiny_adversary', 'hard_adversary', 'normal_bardrix',
        'hard_kaling', 'extreme_seren', 'extreme_blackMage', 'destiny_kaling',
        'normal_limbo', 'destiny_kalos', 'chaos_kalos', 'normal_bellona',
        'destiny_seren', 'normal_kaling', 'normal_maleficStar', 'extreme_lotus'
    ]);

    function capacityIn(node, depth = 0) {
        if (!node || typeof node !== 'object' || depth > 10) return;
        if (Array.isArray(node)) {
            for (const item of node) {
                const limit = capacityIn(item, depth + 1);
                if (limit) return limit;
            }
            return;
        }
        if (node.props?.title === '입장 제한 인원') return Number(childText(node));
        return capacityIn(node.props?.children, depth + 1);
    }

    const limits = new Map();
    function soloOnly(icon, boss) {
        if (/_hilde$/i.test(boss)) return true;
        const button = icon.closest('button');
        const id = button.getAttribute('aria-describedby');
        const detail = id && document.getElementById(id);
        let limit = Number(detail?.querySelector('[title="입장 제한 인원"]')?.textContent);
        if (!limit && !limits.has(boss)) {
            let fiber = currentFiber(button);
            for (let i = 0; fiber && i < 32 && !limit; i++, fiber = fiber.return) {
                if (fiber.stateNode === button.parentElement) break;
                const children = fiber.memoizedProps?.children;
                if (Array.isArray(children)) limit = capacityIn(children);
            }
        }
        if (limit > 0) limits.set(boss, limit);
        return limits.get(boss) === 1;
    }

    // 가상 요소로 표시해 원래 배율 텍스트와 사이트의 갱신 동작을 유지한다.
    const originalTitles = new WeakMap();
    function update() {
        const stale = new Set(document.querySelectorAll(`[${label}]`));
        const oldTimes = new Set(document.querySelectorAll('[data-msc-tip]'));
        if (/^\/ko\/result\/?$/.test(location.pathname)) {
            const minutes = appliedMinutes();
            for (const icon of document.querySelectorAll('img[alt="boss"]')) {
                const card = icon.closest('button')?.parentElement;
                if (!card) continue;
                for (const row of card.querySelectorAll(':scope > div > div')) {
                    const match = row.textContent.trim().match(/^(\[파티\]\s*)?([\d,]+(?:\.\d+)?)\s*%$/);
                    if (!match) continue;
                    const party = !!match[1] && /\/(?:extreme_bardrix|extreme_limbo|hard_jupiter)\.png/.test(icon.src);
                    if (match[1] && !party) continue;
                    const displayed = Number(match[2].replaceAll(',', ''));
                    const exact = party ? partyRate(row) : displayed;
                    const percent = exact ?? displayed;
                    if (!party && (!Number.isFinite(percent) || percent <= 0)) continue;

                    stale.delete(row);
                    if (party && Number.isFinite(exact)) {
                        const value = exact.toFixed(2);
                        row.dataset.mscRate = `[파티] ${value}%`;
                        row.style.setProperty('--msc-rate-size', `${Math.min(0.7, 4 / (value.length + 0.7))}rem`);
                    } else if (row.hasAttribute('data-msc-rate')) {
                        delete row.dataset.mscRate;
                        row.style.removeProperty('--msc-rate-size');
                    }
                    const lucid = icon.src.includes('hard_lucid.png');
                    const boss = icon.src.match(/\/([^/?]+)\.png(?:[?#]|$)/)?.[1] || '';
                    const duoCut = /^2\s*인\s*최소\s*컷$/.test(row.parentElement.firstElementChild.textContent.trim());
                    const duo = !lucid && (duoCut || (highBosses.has(boss) && percent < 90)) &&
                        !soloOnly(icon, boss);
                    const players = duo ? 2 : party ? 3 : 1;
                    // [파티] 100%는 3인 중 1인분이다. 인원 보정 후 마지막에만 초를 반올림한다.
                    const soloPercent = party ? percent / 3 : percent;
                    const time = percent > 0 ? estimate(minutes, duo ? soloPercent * 2 : percent, lucid)
                        : '계산 불가';
                    const warning = soloPercent < reference ? ' (제한 시간 초과)' : '';
                    if (!originalTitles.has(row)) originalTitles.set(row, row.getAttribute('title'));
                    if (row.getAttribute(label) !== time) row.setAttribute(label, time);
                    if (lucid || players > 1) {
                        row.removeAttribute('title');
                        let box = party
                            ? row.parentElement.querySelector(':scope > [data-msc-party]')
                            : row.querySelector(':scope > [data-msc-tip]');
                        if (!box) {
                            box = document.createElement('span');
                            if (party) {
                                box.dataset.mscParty = '';
                                row.after(box);
                            } else row.append(box);
                        }
                        if (party) {
                            box.className = 'font-medium';
                            box.style.color = row.style.color;
                            box.style.fontSize = time.length >= 10 ? '0.58rem' : '0.7rem';
                        }
                        oldTimes.delete(box);
                        box.dataset.mscTime = time;
                        box.dataset.mscTip = players > 1
                            ? partyTooltip(minutes, percent, party, exact === undefined)
                            : `하드 루시드 3페이즈\n40초 안에 3페이즈 체력을 모두 깎아야 합니다.\n예상 소요 시간 ${time.replace(/^3페 /, '')}${warning}`;
                    } else {
                        row.title = `예상 클리어 시간 ${time}\n${minutes}분 기준${warning}`;
                    }
                }
            }
        }
        if (!/^\/ko\/result\/?$/.test(location.pathname)) document.querySelector('[data-msc-settings]')?.remove();
        for (const box of oldTimes) box.remove();
        if (activeTime) {
            if (activeTime.isConnected && (activeTime.dataset.mscTip || activeTime.dataset.mscHelp)) showTip(activeTime);
            else hideTip();
        }
        for (const row of stale) {
            row.removeAttribute(label);
            delete row.dataset.mscRate;
            row.style.removeProperty('--msc-rate-size');
            const title = originalTitles.get(row);
            if (title == null) row.removeAttribute('title');
            else row.title = title;
            originalTitles.delete(row);
        }
    }

    // 다른 메뉴에서 보스컷으로 이동하거나 프리셋을 바꿔도 다시 계산한다.
    let pending = false;
    function schedule() {
        if (pending) return;
        pending = true;
        requestAnimationFrame(() => {
            pending = false;
            update();
        });
    }
    new MutationObserver(schedule).observe(document.body, {
        subtree: true, childList: true, characterData: true,
        attributes: true, attributeFilter: ['src', 'aria-describedby']
    });
    window.addEventListener('popstate', schedule);
    update();
})();
