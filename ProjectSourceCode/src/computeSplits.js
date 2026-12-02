// Splits a total (in integer cents) equally among participants.
// Returns [{ userId, amountCents }] whose amounts add up EXACTLY to totalCents.
function computeSplits(totalCents, userIds) {
    if (!Number.isInteger(totalCents) || totalCents <= 0) {
      throw new Error('totalCents must be a positive integer');
    }
    if (!Array.isArray(userIds) || userIds.length === 0) {
      throw new Error('need at least one participant');
    }
    if (new Set(userIds).size !== userIds.length) {
      throw new Error('participants must be unique');
    }
  
    const base = Math.floor(totalCents / userIds.length);  // everyone's guaranteed share
    const leftover = totalCents % userIds.length;          // cents left over (0 .. n-1)
  
    // The first `leftover` people each pay one extra cent.
    return userIds.map((userId, i) => ({
      userId,
      amountCents: base + (i < leftover ? 1 : 0),
    }));
  }
  
// Custom split: the user types what each person owes (in cents).
// shares: [{ userId, amountCents }]. The amounts must add up EXACTLY to totalCents.
// People with $0 are left out, since they owe nothing for this expense.
function computeCustomSplits(totalCents, shares) {
    if (!Number.isInteger(totalCents) || totalCents <= 0) {
      throw new Error('totalCents must be a positive integer');
    }
    if (!Array.isArray(shares) || shares.length === 0) {
      throw new Error('need at least one participant');
    }
    if (new Set(shares.map((s) => s.userId)).size !== shares.length) {
      throw new Error('participants must be unique');
    }
    if (!shares.every((s) => Number.isInteger(s.amountCents) && s.amountCents >= 0)) {
      throw new Error('each amount must be zero or more');
    }

    const assigned = shares.reduce((total, s) => total + s.amountCents, 0);
    if (assigned !== totalCents) {
      throw new Error('the amounts must add up to the total');
    }

    return shares
      .filter((s) => s.amountCents > 0)
      .map((s) => ({ userId: s.userId, amountCents: s.amountCents }));
  }

  module.exports = computeSplits;
  module.exports.computeCustomSplits = computeCustomSplits;