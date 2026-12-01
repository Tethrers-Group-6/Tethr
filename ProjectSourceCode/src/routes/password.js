router.put('/api/password', async (req, res) => {
    const userId = req.session && req.session.user ? req.session.user.user_id : null;
    if (!userId) {
        return res.status(401).json({ error: 'Not logged in' });
    }

    const { current_password, new_password } = req.body || {};
    if (typeof current_password !== 'string' || typeof new_password !== 'string') {
        return res.status(400).json({ error: 'Current and new password are required' });
    }
    if (new_password.length < 8) {
        return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }
    if (new_password.length > 20) {
        return res.status(400).json({ error: 'Password must be 20 characters or fewer' });
    }

    try {
        const user = await db.oneOrNone('SELECT password_hash FROM users WHERE user_id = $1', [userId]);
        if (!user || !(await bcrypt.compare(current_password, user.password_hash))) {
            return res.status(401).json({ error: 'Current password is incorrect' });
        }
        const hash = await bcrypt.hash(new_password, 10);
        await db.none('UPDATE users SET password_hash = $2 WHERE user_id = $1', [userId, hash]);
        res.json({ message: 'Password updated' });
    } catch (err) {
        console.error('PUT /api/password failed:', err);
        res.status(500).json({ error: 'Could not update password' });
    }
});