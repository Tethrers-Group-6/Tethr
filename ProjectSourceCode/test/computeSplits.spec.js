const { expect } = require('chai');
const computeSplits = require('../src/computeSplits');
const { computeCustomSplits } = computeSplits;

const sum = (splits) => splits.reduce((total, s) => total + s.amountCents, 0);

describe('computeSplits (unit)', () => {
  it('splits evenly when the total divides exactly', () => {
    const result = computeSplits(9240, [1, 5, 6, 3]);
    expect(result.map((s) => s.amountCents)).to.deep.equal([2310, 2310, 2310, 2310]);
  });

  it('gives the leftover cents to the first people (3151 across 4)', () => {
    const result = computeSplits(3151, [2, 3, 4, 5]);
    expect(result.map((s) => s.amountCents)).to.deep.equal([788, 788, 788, 787]);
  });

  it('always adds up to exactly the total', () => {
    for (const [total, n] of [[1, 3], [100, 3], [1000, 7], [99999, 12]]) {
      const ids = Array.from({ length: n }, (_, i) => i + 1);
      expect(sum(computeSplits(total, ids))).to.equal(total);
    }
  });

  it('keeps each person with the matching userId', () => {
    const result = computeSplits(1000, [10, 20, 30]);
    expect(result.map((s) => s.userId)).to.deep.equal([10, 20, 30]);
    expect(result.map((s) => s.amountCents)).to.deep.equal([334, 333, 333]);
  });

  it('gives the whole amount to a single participant', () => {
    expect(computeSplits(500, [1])).to.deep.equal([{ userId: 1, amountCents: 500 }]);
  });

  it('rejects a zero, negative, or non-integer total', () => {
    for (const bad of [0, -5, 10.5, '100', NaN]) {
      expect(() => computeSplits(bad, [1, 2])).to.throw('totalCents must be a positive integer');
    }
  });

  it('rejects an empty participant list', () => {
    expect(() => computeSplits(100, [])).to.throw('need at least one participant');
  });

  it('rejects duplicate participants', () => {
    expect(() => computeSplits(100, [1, 1])).to.throw('participants must be unique');
  });
});

describe('computeCustomSplits (unit)', () => {
  it('keeps each person\'s typed amount when they add up to the total', () => {
    const result = computeCustomSplits(5000, [
      { userId: 1, amountCents: 3000 },
      { userId: 2, amountCents: 1250 },
      { userId: 3, amountCents: 750 },
    ]);
    expect(result).to.deep.equal([
      { userId: 1, amountCents: 3000 },
      { userId: 2, amountCents: 1250 },
      { userId: 3, amountCents: 750 },
    ]);
  });

  it('leaves out people who owe $0', () => {
    const result = computeCustomSplits(2000, [
      { userId: 1, amountCents: 0 },
      { userId: 2, amountCents: 2000 },
    ]);
    expect(result).to.deep.equal([{ userId: 2, amountCents: 2000 }]);
  });

  it('rejects amounts that do not add up to the total (under or over)', () => {
    expect(() => computeCustomSplits(5000, [{ userId: 1, amountCents: 4999 }]))
      .to.throw('the amounts must add up to the total');
    expect(() => computeCustomSplits(5000, [{ userId: 1, amountCents: 3000 }, { userId: 2, amountCents: 2001 }]))
      .to.throw('the amounts must add up to the total');
  });

  it('rejects negative or non-integer amounts', () => {
    expect(() => computeCustomSplits(100, [{ userId: 1, amountCents: 150 }, { userId: 2, amountCents: -50 }]))
      .to.throw('each amount must be zero or more');
    expect(() => computeCustomSplits(100, [{ userId: 1, amountCents: 99.5 }, { userId: 2, amountCents: 0.5 }]))
      .to.throw('each amount must be zero or more');
  });

  it('rejects duplicates, an empty list, and a bad total', () => {
    expect(() => computeCustomSplits(100, [{ userId: 1, amountCents: 50 }, { userId: 1, amountCents: 50 }]))
      .to.throw('participants must be unique');
    expect(() => computeCustomSplits(100, [])).to.throw('need at least one participant');
    expect(() => computeCustomSplits(0, [{ userId: 1, amountCents: 0 }]))
      .to.throw('totalCents must be a positive integer');
  });
});
