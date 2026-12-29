/**
 * Kết luận viết tiếng Anh được nhận bằng từ khóa tiếng Anh tương đương; kết luận tiếng Việt chấm như cũ.
 */
import { describe, expect, it } from 'vitest';
import { gradeSubmission, KEYWORD_EN, keywordHit } from '../gradingEngine';
import { BUILTIN_PLUGINS } from '../../plugins/pluginRegistry';

const conclusionScore = (resultLabelPart: string, conclusion: string): number => {
  const plugin = BUILTIN_PLUGINS.find((p) => p.conclusionKeywords.includes(resultLabelPart))!;
  const r = gradeSubmission({ plugin, trials: [], studentValue: 1, trueValue: 1, completedSteps: [], ppe: { goggles: true, gloves: true, labelCheck: true }, incidentCount: 0, conclusion, meniscusErrorMl: null }, 1);
  return r.criteria.find((c) => c.id === 'conclusion')!.earned;
};

describe('từ khóa kết luận tiếng Anh', () => {
  it('mọi từ khóa của 24 bài đều nhận được tiếng Anh (trừ từ viết giống nhau ở hai thứ tiếng)', () => {
    const same = ['S/V', 'ATP', 'pH', 'electron', 'enthalpy', 'halogen', '9,8'];
    const missing = BUILTIN_PLUGINS.flatMap((p) => p.conclusionKeywords).filter((k) => !KEYWORD_EN[k] && !same.includes(k));
    expect(missing).toEqual([]);
  });

  it.each([
    ['ưu trương', 'In a hypertonic solution cells lose water by osmosis; in a hypotonic one they swell, and isotonic means no net change.'],
    ['suất điện động', 'The graph of U against I is a straight line giving the e.m.f. of the cell and its internal resistance.'],
    ['tỉ lệ thuận', 'Acceleration is directly proportional to the force and inversely proportional to the mass of the glider.'],
    ['xúc tác', 'The catalyst increases the reaction rate and is not used up during the reaction.'],
    ['tỏa nhiệt', 'Exothermic processes have a negative enthalpy change while endothermic ones are positive.']
  ])('bài có "%s": kết luận tiếng Anh đủ ý được 10/10', (kw, text) => {
    expect(conclusionScore(kw, text)).toBe(10);
  });

  it('tiếng Anh thiếu ý thì không được điểm từ khóa đó', () => {
    expect(conclusionScore('suất điện động', 'We did the experiment carefully and wrote down all the numbers we saw.')).toBe(4);
  });

  it('không nhận nhầm nghĩa ngược hoặc từ dính trong từ khác', () => {
    expect(keywordHit('tỉ lệ thuận', 'acceleration is inversely proportional to mass')).toBe(false);
    expect(keywordHit('không bị tiêu hao', 'the catalyst is used up')).toBe(false);
    expect(keywordHit('khối lượng', 'a massive change')).toBe(false);
    expect(keywordHit('tăng', 'the temperature increases')).toBe(true);
  });

  it('tiếng Việt vẫn chấm như cũ (kể cả không dấu)', () => {
    expect(conclusionScore('suất điện động', 'Đồ thị là đường thẳng cho biết suất điện động và điện trở trong của pin.')).toBe(10);
    expect(keywordHit('suất điện động', 'suat dien dong cua pin')).toBe(true);
  });
});

/** Số nhiều, dạng -ly / -al và chia động từ: không được trượt oan chỉ vì khớp trọn từ */
const FORMS: Record<string, string> = {
  'nhân sơ': 'prokaryote,prokaryotes,prokaryotic,prokaryotically',
  'nhân thực': 'eukaryote,eukaryotes,eukaryotic',
  'màng nhân': 'nuclear membranes,nuclear envelope',
  'kích thước': 'size,sizes,dimensions,dimensional,larger,smaller',
  'trao đổi chất': 'exchange,exchanges,exchanged,metabolism,metabolic,metabolically,metabolise,metabolize',
  'ưu trương': 'hypertonic,hypertonicity',
  'nhược trương': 'hypotonic,hypotonicity',
  'đẳng trương': 'isotonic,isotonically',
  'thẩm thấu': 'osmosis,osmotic,osmotically',
  'thụ thể': 'receptor,receptors',
  'tiếp nhận': 'reception,receives,receiving,bind,binds,binding,bound',
  'đáp ứng': 'response,responses,responds,responded,responsive',
  'biến tính': 'denature,denatures,denatured,denaturing,denaturation,denaturant',
  'hoạt tính': 'activity,activities,active,actively',
  'nhiệt độ': 'temperature,temperatures',
  'nhiệt độ tối ưu': 'optimum temperature,optimal temperatures,temperature optimum',
  'lũy thừa': 'exponential,exponentially,logarithmic,logarithmically,log phase',
  'cân bằng': 'stationary,equilibrium,equilibria,equilibrates,balance,balanced,balances',
  'thế hệ': 'generation,generations,generational,doubling times',
  'nguyên phân': 'mitosis,mitotic,mitotically',
  'giảm phân': 'meiosis,meiotic',
  'nhiễm sắc thể': 'chromosome,chromosomes',
  'độ âm điện': 'electronegativity,electronegativities,electronegative',
  'phân cực': 'polar,polarity,polarised,polarized,polarisation',
  'số oxi hóa': 'oxidation number,oxidation numbers,oxidation states',
  'chất khử': 'reducing agent,reducing agents,reductants',
  'chất oxi hóa': 'oxidising agent,oxidizing agents,oxidants',
  'tốc độ': 'speed,speeds,rate,rates,velocity,velocities',
  'tốc độ phản ứng': 'reaction rate,reaction rates,rates of reaction,rate of the reaction',
  'nồng độ': 'concentration,concentrations',
  'tăng': 'increase,increases,increasing,increasingly,faster,higher,rises,risen,rising',
  'kết tủa': 'precipitate,precipitates,precipitated,precipitating,precipitation',
  'lọ': 'bottle,bottles,flasks,jars,vials',
  'điểm cuối': 'end point,endpoint,end-points',
  'tỏa nhiệt': 'exothermic,exothermically,releases heat',
  'thu nhiệt': 'endothermic,endothermically,absorbs heat',
  'xúc tác': 'catalyst,catalysts,catalysis,catalytic,catalytically,catalyses,catalyzed',
  'không bị tiêu hao': 'not consumed,not used up,unchanged',
  'suất điện động': 'electromotive force,electromotive forces,emf,e.m.f',
  'điện trở trong': 'internal resistance,internal resistances',
  'đồ thị': 'graph,graphs,graphical,graphically,plot,plots,plotted,plotting',
  'lực cản': 'drag,drags,resistive forces,air resistance',
  'tốc độ giới hạn': 'terminal speed,terminal velocity,terminal velocities',
  'lực nâng': 'lift,lifts,upthrust,buoyancy,buoyant,buoyantly',
  'hợp lực': 'resultant,resultants,net forces',
  'hình bình hành': 'parallelogram,parallelograms',
  'sai lệch': 'deviation,deviations,deviates,differs,different,differences,discrepancies,errors',
  'gia tốc': 'acceleration,accelerations,accelerates,accelerating',
  'sai số': 'error,errors,uncertainty,uncertainties',
  'trung bình': 'average,averages,averaged,mean,mean value',
  'động lượng': 'momentum,momenta',
  'bảo toàn': 'conserved,conserves,conservation,conservational',
  'va chạm': 'collision,collisions,collide,collides,colliding',
  'tỉ lệ thuận': 'directly proportional,linearly proportional,proportionally,direct proportionality',
  'tỉ lệ nghịch': 'inversely proportional,inverse proportion,inverse proportionality,inversely proportionally',
  'khối lượng': 'mass,masses'
};

describe('dạng từ thường gặp', () => {
  it('mọi từ khóa có cách nói tiếng Anh đều được kiểm', () => {
    expect(Object.keys(KEYWORD_EN).filter((k) => !FORMS[k])).toEqual([]);
  });

  it('số nhiều, -ly, -al và chia động từ đều được nhận', () => {
    const missed = Object.entries(FORMS).flatMap(([k, list]) =>
      list.split(',').filter((w) => !(w === 'proportionally' ? keywordHit(k, `y varies directly proportionally with x`) : keywordHit(k, `We saw ${w} here.`))).map((w) => `${k}: ${w}`)
    );
    expect(missed).toEqual([]);
  });

  it.each([
    ['vl10-luc-can-luc-nang', 'The drag force grows until the ball reaches terminal velocity; buoyancy also acts on it.'],
    ['vl10-gia-toc-roi-tu-do', 'The acceleration of free fall is close to 9.8 m/s², and the uncertainty is small.'],
    ['sh10-co-nguyen-sinh', 'In hypertonic solution water leaves by osmosis; hypotonic and isotonic do not plasmolyse.']
  ])('bài %s: kết luận tiếng Anh đủ ý được 10 điểm', (id, text) => {
    const plugin = BUILTIN_PLUGINS.find((p) => p.id === id)!;
    expect(conclusionScore(plugin.conclusionKeywords[0], text)).toBe(10);
  });

  it('không cộng nhầm: tiền tố dính từ khác, và bài tiếng Việt không liên quan', () => {
    expect(keywordHit('nhân sơ', 'Eukaryotic cells were seen.')).toBe(false);
    expect(keywordHit('hoạt tính', 'the enzyme is inactive')).toBe(false);
    expect(keywordHit('lực nâng', 'Em thả viên bi vào ống và thấy nó chìm xuống đáy sau vài giây.')).toBe(false);
  });
});
