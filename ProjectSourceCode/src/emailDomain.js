const dns = require('dns').promises;

// Returns false only when DNS clearly says the domain does not exist.
// Any other problem (timeout, DNS down) returns true, so a real user is never blocked by our network.
async function domainCanReceiveMail(email) {
    const domain = String(email).split('@')[1];
    if (!domain) {
        return false;
    }

    try {
        const records = await dns.resolveMx(domain);
        return records.length > 0;
    } catch (err) {
        if (err.code === 'ENOTFOUND' || err.code === 'ENODATA') {
            return false;
        }
        return true;
    }
}

module.exports = domainCanReceiveMail;