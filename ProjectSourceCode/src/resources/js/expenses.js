// helpers

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) {
        node.className = className;
    }

    if (text !== undefined) {
        node.textContent = text;
    }

    return node;
}


// Pure functions (no DOM, so they can be unit tested)

// 9240 -> "$92.40"
function formatCents(cents) {
    const sign = cents < 0 ? '-' : '';
    const abs = Math.abs(cents);
    return sign + '$' + Math.floor(abs / 100).toLocaleString('en-US') + '.' + String(abs % 100).padStart(2, '0');
}


// Strip "$", commas and spaces a user might type
function cleanMoney(text) {
    return String(text === undefined || text === null ? '' : text).replace(/[$,\s]/g, '');
}


// For the "left to assign" display and "Split the rest evenly" only; the server re-checks everything.
// "" -> null (blank), "12.5" -> 1250, "0" -> 0, "abc" -> NaN
function textToCents(text) {
    const clean = cleanMoney(text);
    if (clean === '') {
        return null;
    }
    const match = /^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(clean);
    if (!match) {
        return NaN;
    }
    return Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0'));
}


// 1250 -> "12.50" (what goes back into an input box)
function centsToInput(cents) {
    return Math.floor(cents / 100) + '.' + String(cents % 100).padStart(2, '0');
}


// "Split the rest evenly": whatever the filled-in boxes don't cover is divided among the blank ones.
// entries: [{ id, cents }] where cents is null for a blank box.
// Returns { fills: [{ id, cents }] } or { error: '...' }. Extra cents go to the first blank people.
function splitRestEvenly(totalCents, entries) {
    if (!Number.isInteger(totalCents) || totalCents <= 0) {
        return { error: 'Enter the total amount first.' };
    }
    if (entries.some(e => Number.isNaN(e.cents))) {
        return { error: 'Fix the amounts that are not dollar amounts first.' };
    }

    const blanks = entries.filter(e => e.cents === null);
    if (blanks.length === 0) {
        return { error: 'Leave the boxes blank for the people who should split the rest.' };
    }

    const assigned = entries.reduce((sum, e) => sum + (e.cents || 0), 0);
    const rest = totalCents - assigned;
    if (rest < 0) {
        return { error: 'The amounts you typed are already more than the total.' };
    }

    const base = Math.floor(rest / blanks.length);
    const leftover = rest % blanks.length;
    return { fills: blanks.map((e, i) => ({ id: e.id, cents: base + (i < leftover ? 1 : 0) })) };
}


// Turn what the user typed into the JSON the server expects.
// Amounts stay TEXT ("92.40"): the server converts them to cents and does the real checks.
function buildPayload(values) {
    const splitType = values.splitType === 'custom' ? 'custom' : 'equal';
    const payload = {
        circleId: Number(values.circleId),
        name: String(values.name || '').trim(),
        amount: cleanMoney(values.amount),
        splitType
    };

    if (splitType === 'custom') {
        // Blank boxes are left out: those people owe nothing
        payload.shares = (values.shares || [])
            .filter(s => cleanMoney(s.amount) !== '')
            .map(s => ({ userId: Number(s.userId), amount: cleanMoney(s.amount) }));
    } else {
        payload.participantIds = (values.participantIds || []).map(Number);
    }

    if (values.expenseDate) {
        payload.expenseDate = values.expenseDate;
    }

    const note = String(values.note || '').trim();
    if (note) {
        payload.note = note;
    }

    return payload;
}


// Page state

let myId = null;
let membersById = {};


// Rendering

function showNotice(message) {
    const notice = document.getElementById('notice');
    notice.textContent = message;
    notice.hidden = false;
}


function showError(message) {
    const box = document.getElementById('form-error');
    box.textContent = message;
    box.hidden = false;
}


function clearMessages() {
    document.getElementById('notice').hidden = true;
    document.getElementById('form-error').hidden = true;
    document.getElementById('result').hidden = true;
}


function todayLocalISO() {
    const d = new Date();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + month + '-' + day;
}


function renderParticipants(members) {
    const box = document.getElementById('participants');
    box.replaceChildren();

    members.forEach(m => {
        const isMe = m.id === myId;
        const row = el('div', 'd-flex align-items-center gap-2');

        // Equal mode: a checkbox per person
        const check = el('div', 'form-check mb-0 equal-only');
        const input = el('input', 'form-check-input');
        input.type = 'checkbox';
        input.id = 'member-' + m.id;
        input.value = m.id;
        input.checked = true;
        input.disabled = isMe;
        check.appendChild(input);

        const label = el('label', 'form-check-label flex-grow-1', isMe ? m.name + ' (you)' : m.name);
        label.htmlFor = input.id;

        // Custom mode: a dollar box per person
        const money = el('div', 'input-group input-group-sm custom-only');
        money.style.maxWidth = '9rem';
        money.appendChild(el('span', 'input-group-text', '$'));
        const amount = el('input', 'form-control share-amount');
        amount.type = 'text';
        amount.inputMode = 'decimal';
        amount.placeholder = '0.00';
        amount.dataset.userId = m.id;
        amount.setAttribute('aria-label', 'Amount ' + (isMe ? 'you owe' : m.name + ' owes'));
        amount.addEventListener('input', updateRemaining);
        money.appendChild(amount);

        row.append(check, label, money);
        box.appendChild(row);
    });

    applySplitMode();
}


function currentSplitType() {
    return document.getElementById('split-custom').checked ? 'custom' : 'equal';
}


// Show the checkboxes (equal) or the dollar boxes (custom)
function applySplitMode() {
    const custom = currentSplitType() === 'custom';
    document.querySelectorAll('#participants .equal-only').forEach(n => { n.hidden = custom; });
    document.querySelectorAll('#participants .custom-only').forEach(n => {
        n.hidden = !custom;
        n.classList.toggle('d-none', !custom);
    });
    document.getElementById('equal-help').hidden = custom;
    document.getElementById('custom-tools').hidden = !custom;
    updateRemaining();
}


function shareEntries() {
    return Array.from(document.querySelectorAll('#participants .share-amount')).map(box => ({
        id: Number(box.dataset.userId),
        cents: textToCents(box.value)
    }));
}


// "$4.20 left to assign" under the custom boxes
function updateRemaining() {
    const line = document.getElementById('remaining');
    if (!line || currentSplitType() !== 'custom') {
        return;
    }

    const total = textToCents(document.getElementById('amount').value);
    const entries = shareEntries();

    if (!Number.isInteger(total) || total <= 0) {
        line.textContent = 'Enter the total amount above.';
        line.className = 'form-text m-0';
        return;
    }
    if (entries.some(e => Number.isNaN(e.cents))) {
        line.textContent = 'One of the amounts is not a dollar amount.';
        line.className = 'form-text m-0 text-danger';
        return;
    }

    const rest = total - entries.reduce((sum, e) => sum + (e.cents || 0), 0);
    if (rest === 0) {
        line.textContent = 'All ' + formatCents(total) + ' assigned.';
        line.className = 'form-text m-0 text-success';
    } else if (rest > 0) {
        line.textContent = formatCents(rest) + ' left to assign.';
        line.className = 'form-text m-0';
    } else {
        line.textContent = formatCents(-rest) + ' more than the total.';
        line.className = 'form-text m-0 text-danger';
    }
}


function handleSplitRest() {
    clearMessages();
    const total = textToCents(document.getElementById('amount').value);
    const result = splitRestEvenly(total, shareEntries());

    if (result.error) {
        showError(result.error);
        return;
    }

    result.fills.forEach(f => {
        const box = document.querySelector('#participants .share-amount[data-user-id="' + f.id + '"]');
        if (box) {
            box.value = centsToInput(f.cents);
        }
    });
    updateRemaining();
}


function renderResult(expense, circleId) {
    document.getElementById('result-title').textContent =
        'Added ' + expense.name + ' (' + formatCents(expense.totalCents) + ')';

    const list = document.getElementById('result-splits');
    list.replaceChildren();
    expense.splits.forEach(s => {
        const person = membersById[s.userId];
        const name = s.userId === myId ? 'You' : (person ? person.name : 'Member ' + s.userId);
        list.appendChild(el('li', '', name + ': ' + formatCents(s.amountCents)));
    });

    document.getElementById('result-link').href = '/circles/' + encodeURIComponent(circleId);
    document.getElementById('result').hidden = false;
}


// Load

// Redirects to /login and returns null on 401, so callers can just stop
async function getJSON(url) {
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (res.status === 401) {
        window.location.href = '/login';
        return null;
    }

    if (!res.ok) {
        throw new Error('HTTP ' + res.status);
    }

    return res.json();
}


async function loadMembers(circleId) {
    try {
        const data = await getJSON('/api/circles/' + encodeURIComponent(circleId));
        if (!data) {
            return;
        }

        myId = data.me.id;
        membersById = {};
        data.members.forEach(m => { membersById[m.id] = m; });
        renderParticipants(data.members);

    } catch (err) {
        showError('Could not load the members of that circle.');
    }
}


async function loadCircles() {
    try {
        const data = await getJSON('/api/circles');
        if (!data) {
            return;
        }

        const select = document.getElementById('circle');
        select.replaceChildren();

        if (data.circles.length === 0) {
            showNotice('You are not in any circles yet. Create or join one first.');
            document.getElementById('submit-btn').disabled = true;
            return;
        }

        data.circles.forEach(c => {
            const option = el('option', '', c.name);
            option.value = c.id;
            select.appendChild(option);
        });

        // /expenses?circle=3 preselects that circle (used by the circle page's button)
        const wanted = new URLSearchParams(window.location.search).get('circle');
        if (wanted && data.circles.some(c => String(c.id) === wanted)) {
            select.value = wanted;
        }

        await loadMembers(select.value);

    } catch (err) {
        showError('Could not load your circles. Please refresh the page.');
    }
}


// Submit

function readForm() {
    const checked = document.querySelectorAll('#participants input:checked');
    return {
        circleId: document.getElementById('circle').value,
        name: document.getElementById('name').value,
        amount: document.getElementById('amount').value,
        expenseDate: document.getElementById('expense-date').value,
        note: document.getElementById('note').value,
        splitType: currentSplitType(),
        participantIds: Array.from(checked).map(box => box.value),
        shares: Array.from(document.querySelectorAll('#participants .share-amount')).map(box => ({
            userId: box.dataset.userId,
            amount: box.value
        }))
    };
}


async function handleSubmit(event) {
    event.preventDefault();
    clearMessages();

    const payload = buildPayload(readForm());

    if (payload.splitType === 'equal' && payload.participantIds.length < 2) {
        showError('Pick at least one other person to split with.');
        return;
    }

    if (payload.splitType === 'custom') {
        const total = textToCents(payload.amount);
        const entries = shareEntries();
        if (entries.some(e => Number.isNaN(e.cents))) {
            showError('Each amount must be a dollar amount like 12.50.');
            return;
        }
        if (!entries.some(e => e.id !== myId && e.cents > 0)) {
            showError('Enter what at least one other person owes.');
            return;
        }
        const assigned = entries.reduce((sum, e) => sum + (e.cents || 0), 0);
        if (Number.isInteger(total) && assigned !== total) {
            showError('The amounts add up to ' + formatCents(assigned) + ' but the total is ' + formatCents(total) + '.');
            return;
        }
    }

    const button = document.getElementById('submit-btn');
    button.disabled = true;

    try {
        const res = await fetch('/api/expenses', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify(payload)
        });

        if (res.status === 401) {
            window.location.href = '/login';
            return;
        }

        let data = {};
        try {
            data = await res.json();
        } catch (e) {
            // response had no JSON body
        }

        if (!res.ok) {
            showError(data.error || 'Something went wrong. Please try again.');
            return;
        }

        renderResult(data.expense, payload.circleId);
        document.getElementById('name').value = '';
        document.getElementById('amount').value = '';
        document.getElementById('note').value = '';
        document.querySelectorAll('#participants .share-amount').forEach(box => { box.value = ''; });
        updateRemaining();

    } catch (err) {
        showError('Could not reach the server. Please try again.');

    } finally {
        button.disabled = false;
    }
}


function init() {
    document.getElementById('expense-date').value = todayLocalISO();
    document.getElementById('expense-form').addEventListener('submit', handleSubmit);
    document.getElementById('split-equal').addEventListener('change', applySplitMode);
    document.getElementById('split-custom').addEventListener('change', applySplitMode);
    document.getElementById('split-rest-btn').addEventListener('click', handleSplitRest);
    document.getElementById('amount').addEventListener('input', updateRemaining);
    document.getElementById('circle').addEventListener('change', event => {
        clearMessages();
        loadMembers(event.target.value);
    });

    loadCircles();
}


if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', init);
}


if (typeof module !== 'undefined' && module.exports) {
    module.exports = { formatCents, buildPayload, textToCents, centsToInput, splitRestEvenly };
}