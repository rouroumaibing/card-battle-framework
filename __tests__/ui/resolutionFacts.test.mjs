import { computeResolutionFacts } from '../../framework/ui/shell/fx/resolutionFacts.mjs';

// 精简 state 桩：只含 computeResolutionFacts 关心的字段
// players[side] = { baseHealth, field: [{id, attack, health}], hand: [] }
const boardState = (fields, hands = [[], []], bases = [20, 20]) => ({
  players: [
    { baseHealth: bases[0], field: fields[0], hand: hands[0] },
    { baseHealth: bases[1], field: fields[1], hand: hands[1] },
  ],
});

test('检出随从受伤', () => {
  const before = boardState([[{ id: 'a', health: 5 }], []]);
  const after = boardState([[{ id: 'a', health: 2 }], []]);
  const facts = computeResolutionFacts(before, after);
  expect(facts.damages).toContainEqual({ target: 'a', amount: 3 });
});

test('检出随从死亡（带 side）', () => {
  const before = boardState([[{ id: 'a', health: 1 }], []]);
  const after = boardState([[], []]);
  const facts = computeResolutionFacts(before, after);
  expect(facts.deaths).toContainEqual({ id: 'a', side: 0 });
});

test('检出基地掉血', () => {
  const before = boardState([[], []]);
  const after = boardState([[], []], [[], []], [15, 20]);
  const facts = computeResolutionFacts(before, after);
  expect(facts.damages).toContainEqual({ target: 'base:0', amount: 5 });
});

test('检出随从治疗', () => {
  const before = boardState([[{ id: 'a', health: 2 }], []]);
  const after = boardState([[{ id: 'a', health: 5 }], []]);
  const facts = computeResolutionFacts(before, after);
  expect(facts.heals).toContainEqual({ target: 'a', amount: 3 });
});

test('检出新召唤随从（带 side）', () => {
  const before = boardState([[], []]);
  const after = boardState([[{ id: 'b', health: 4 }], []]);
  const facts = computeResolutionFacts(before, after);
  expect(facts.summons).toContainEqual({ id: 'b', side: 0 });
});

test('检出随从换主（控制转移），不误判死亡/召唤', () => {
  const before = boardState([[{ id: 'c', attack: 2, health: 3 }], []]);
  const after = boardState([[], [{ id: 'c', attack: 2, health: 3 }]]);
  const facts = computeResolutionFacts(before, after);
  expect(facts.controlSwitched).toContainEqual({ id: 'c', fromIndex: 0, toIndex: 1 });
  expect(facts.deaths).toHaveLength(0);
  expect(facts.summons).toHaveLength(0);
});

test('检出增益（攻/血提升）', () => {
  const before = boardState([[{ id: 'd', attack: 2, health: 3 }], []]);
  const after = boardState([[{ id: 'd', attack: 4, health: 5 }], []]);
  const facts = computeResolutionFacts(before, after);
  expect(facts.buffs).toContainEqual({ id: 'd', side: 0 });
});

test('检出抽牌（按 side 计数）', () => {
  const before = boardState([[], []], [[{ id: 'h1' }], []]);
  const after = boardState([[], []], [[{ id: 'h1' }, { id: 'h2' }, { id: 'h3' }], []]);
  const facts = computeResolutionFacts(before, after);
  expect(facts.draws).toContainEqual({ side: 0, count: 2 });
});
