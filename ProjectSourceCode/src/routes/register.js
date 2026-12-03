const express = require('express');
const bcrypt = require('bcryptjs');
const domainCanReceiveMail = require('../emailDomain');
const validateRegistration = require('../validateRegistration');

module.exports = function (db) {
    const router = express.Router();

    router.post('/register', async (req, res) => {
        const check = validateRegistration(req.body);
        if (!check.valid) {
            return res.status(400).json({ error: check.error });
        }

        const { display_name, email, password } = check.cleaned;

        if (!(await domainCanReceiveMail(email))) {
            return res.status(400).json({ error: 'That email domain does not exist' });
        }

        try {
            const hash = await bcrypt.hash(password, 10);
            await db.none(
                'INSERT INTO users (display_name, email, password_hash) VALUES ($1, $2, $3)',
                [display_name, email, hash]
            );
            res.status(201).json({ message: 'Registration successful' });
        } catch (err) {
            if (err.code === '23505') {
                return res.status(409).json({ error: 'Email already registered' }); // 409: email already registered
            }
            console.error('POST /register failed:', err);
            res.status(500).json({ error: 'Could not register, please try again later' });
        }
    });

    return router;
};