// UNIT tests for the pure helpers in the Add Expense page script (no DOM, no server).
const { expect } = require('chai');
const { buildPayload, textToCents, centsToInput, splitRestEvenly } = require('../src/resources/js/expenses');

describe('Add Expense page helpers (unit)', () => {
  it('textToCents reads what a user types', () => {
    expect(textToCents('')).to.equal(null);
    expect(textToCents('  ')).to.equal(null);
    expect(textToCents('12.5')).to.equal(1250);
    expect(textToCents('$1,000.05')).to.equal(100005);
    expect(textToCents('0')).to.equal(0);
    expect(textToCents('abc')).to.be.NaN;
    expect(textToCents('1.234')).to.be.NaN;
  });

  it('centsToInput writes cents back as a box value', () => {
    expect(centsToInput(2334)).to.equal('23.34');
    expect(centsToInput(5)).to.equal('0.05');
  });

  it('splitRestEvenly divides what is left among the blank boxes, adding up exactly', () => {
    const result = splitRestEvenly(10000, [
      { id: 1, cents: 3000 }, { id: 2, cents: null }, { id: 3, cents: null }, { id: 4, cents: null },
    ]);
    expect(result.fills).to.deep.equal([
      { id: 2, cents: 2334 }, { id: 3, cents: 2333 }, { id: 4, cents: 2333 },
    ]);
  });

  it('splitRestEvenly explains what is wrong instead of guessing', () => {
    expect(splitRestEvenly(null, [{ id: 1, cents: null }]).error).to.match(/total/);
    expect(splitRestEvenly(1000, [{ id: 1, cents: 1000 }]).error).to.match(/blank/);
    expect(splitRestEvenly(1000, [{ id: 1, cents: 1500 }, { id: 2, cents: null }]).error).to.match(/more than the total/);
    expect(splitRestEvenly(1000, [{ id: 1, cents: NaN }, { id: 2, cents: null }]).error).to.match(/not dollar amounts/);
  });

  it('buildPayload sends participantIds for equal and only filled-in shares for custom', () => {
    const equal = buildPayload({ circleId: '3', name: ' Pizza ', amount: '$30', participantIds: ['1', '2'] });
    expect(equal).to.deep.equal({ circleId: 3, name: 'Pizza', amount: '30', splitType: 'equal', participantIds: [1, 2] });

    const custom = buildPayload({
      circleId: '3', name: 'Pizza', amount: '30', splitType: 'custom',
      shares: [{ userId: '1', amount: '$20' }, { userId: '2', amount: '' }, { userId: '5', amount: '10.00' }],
    });
    expect(custom.splitType).to.equal('custom');
    expect(custom.participantIds).to.equal(undefined);
    expect(custom.shares).to.deep.equal([{ userId: 1, amount: '20' }, { userId: 5, amount: '10.00' }]);
  });
});
