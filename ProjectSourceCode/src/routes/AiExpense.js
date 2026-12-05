// POST /api/expenses/parse  { circle_id, text }  ->  { name, amount, date, note, participant_ids }
// Turns a sentence like "pizza $40 with Pearl and Isha" into values for the Add Expense form.
// Nothing is saved here: the user reviews the filled-in form and presses Add Expense themselves.
//   200 parsed | 400 bad input | 401 not logged in | 404 not a member | 422 no amount found
//   502 AI call failed | 503 no API key
const express = require('express');
 
const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash';
 
async function askGemini(prompt) {
    const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
        {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': process.env.GEMINI_API_KEY
            },
            body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
                generationConfig: { responseMimeType: 'application/json' }
            })
        }
    );
    if (!res.ok) {
        throw new Error(`Gemini ${res.status}: ${await res.text()}`);
    }
    const data = await res.json();
    const parts = data.candidates && data.candidates[0] && data.candidates[0].content
        ? data.candidates[0].content.parts
        : [];
    const text = (parts || []).map((p) => p.text || '').join('').trim();
    if (!text) {
        throw new Error('Empty AI response');
    }
    return text;
}
 
// The AI's answer is untrusted: pull out the JSON, then check every field ourselves.
function readJson(text) {
    const cleaned = text.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    return JSON.parse(cleaned);
}
 
function cleanDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return null;
    }
    const d = new Date(`${value}T00:00:00Z`);
    return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value ? null : value;
}
 
module.exports = function (db, options = {}) {
    const router = express.Router();
    const ask = options.ask || askGemini; // tests pass their own function so they never call the real API
 
    router.post('/api/expenses/parse', async (req, res) => {
        const userId = req.session && req.session.user ? req.session.user.user_id : null;
        if (!userId) {
            return res.status(401).json({ error: 'Not logged in' });
        }
 
        const circleId = Number(req.body && req.body.circle_id);
        const text = typeof (req.body && req.body.text) === 'string' ? req.body.text.trim() : '';
        if (!Number.isInteger(circleId)) {
            return res.status(400).json({ error: 'Pick a circle first' });
        }
        if (!text || text.length > 300) {
            return res.status(400).json({ error: 'Describe the expense in 1 to 300 characters' });
        }
        if (!options.ask && !process.env.GEMINI_API_KEY) {
            return res.status(503).json({ error: 'AI fill is not set up on this server' });
        }
 
        try {
            // Only circle members may use a circle's member list
            const members = await db.any(
                `SELECT u.user_id, u.display_name
                 FROM circle_members me
                 JOIN circle_members m ON m.circle_id = me.circle_id
                 JOIN users u ON u.user_id = m.user_id
                 WHERE me.circle_id = $1 AND me.user_id = $2`,
                [circleId, userId]
            );
            if (members.length === 0) {
                return res.status(404).json({ error: 'Circle not found' });
            }
 
            const today = new Date().toISOString().slice(0, 10);
            const prompt = [
                'You convert one sentence about a shared expense into JSON for a form.',
                'Return ONLY a JSON object with exactly these keys:',
                '  "name": short description of what it was for (max 100 characters)',
                '  "amount": the total as a number with no currency symbol, or null if no amount is stated',
                '  "date": YYYY-MM-DD if the sentence gives or implies a date (use today\'s date to resolve words like "yesterday"), otherwise null',
                '  "note": extra detail worth keeping, or an empty string',
                '  "participant_ids": array of user_id numbers for the people splitting the cost.',
                '     Use only ids from the member list. If the sentence says "everyone" or names nobody, include all members.',
                'Never invent an amount or a person.',
                '',
                `Today: ${today}`,
                'Members:',
                ...members.map((m) => `- user_id ${m.user_id}: ${m.display_name}`),
                '',
                `Sentence: ${JSON.stringify(text)}`
            ].join('\n');
 
            let parsed;
            try {
                parsed = readJson(await ask(prompt));
            } catch (err) {
                console.error('POST /api/expenses/parse bad AI output:', err);
                return res.status(502).json({ error: 'Could not understand that, try rewording it' });
            }
 
            const amount = Number(parsed.amount);
            if (!Number.isFinite(amount) || amount <= 0 || amount > 99999999.99) {
                return res.status(422).json({ error: 'Could not find an amount, include a dollar amount' });
            }
 
            const memberIds = new Set(members.map((m) => m.user_id));
            const ids = new Set(
                (Array.isArray(parsed.participant_ids) ? parsed.participant_ids : [])
                    .map(Number)
                    .filter((id) => memberIds.has(id))
            );
            ids.add(userId); // the person adding the expense paid, so they are always in the split
 
            res.json({
                name: String(parsed.name || '').trim().slice(0, 100),
                amount: (Math.round(amount * 100) / 100).toFixed(2),
                date: cleanDate(parsed.date),
                note: String(parsed.note || '').trim().slice(0, 500),
                participant_ids: [...ids]
            });
        } catch (err) {
            console.error('POST /api/expenses/parse failed:', err);
            res.status(502).json({ error: 'AI fill is unavailable right now' });
        }
    });
 
    return router;
};
 