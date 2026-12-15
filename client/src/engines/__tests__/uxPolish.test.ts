/**
 * Kiểm thử các hàm thuần của đợt chỉnh giao diện: nhãn kết quả trong câu, tìm bài không dấu, tiêu đề phiếu bài mở rộng,
 * hệ số lùi camera theo tỉ lệ khung hình.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { labelInSentence } from '../../utils/submitCheck';
import { isExtensionLesson, matchesQuery, sheetHeading } from '../../utils/lessonMeta';
import { DEFAULT_DESIGN_ASPECT, MAX_PULLBACK, framingFactor, pulledBackPosition } from '../../core/aspectFraming';
import { designAspectOf } from '../sceneFactory';
import { BUILTIN_PLUGINS } from '../../plugins/pluginRegistry';

describe('labelInSentence — không phá công thức hóa học', () => {
  it('chỉ hạ chữ cái đầu của từ thường', () => {
    expect(labelInSentence('Nồng độ Fe²⁺ trong dung dịch FeSO₄')).toBe('nồng độ Fe²⁺ trong dung dịch FeSO₄');
    expect(labelInSentence('Tổng động lượng của hệ TRƯỚC va chạm')).toBe('tổng động lượng của hệ TRƯỚC va chạm');
  });
  it('giữ nguyên khi mở đầu bằng công thức, kí hiệu hoặc chữ viết tắt', () => {
    expect(labelInSentence('Fe²⁺ còn lại')).toBe('Fe²⁺ còn lại');
    expect(labelInSentence('FeSO₄ đã dùng')).toBe('FeSO₄ đã dùng');
    expect(labelInSentence('KMnO₄ đã nhỏ')).toBe('KMnO₄ đã nhỏ');
    expect(labelInSentence('pH tối ưu')).toBe('pH tối ưu');
    expect(labelInSentence('R ngoài')).toBe('R ngoài');
    expect(labelInSentence('ADN tách được')).toBe('ADN tách được');
  });
});

describe('Tìm bài không phân biệt dấu', () => {
  it('gõ không dấu, chữ số thường vẫn khớp', () => {
    expect(matchesQuery('chuan do', 'Chuẩn độ Fe²⁺ bằng KMnO₄')).toBe(true);
    expect(matchesQuery('kmno4', 'Chuẩn độ Fe²⁺ bằng KMnO₄')).toBe(true);
    expect(matchesQuery('dong luong', 'Bài 30 – Động lượng')).toBe(true);
    expect(matchesQuery('enzyme', 'Bài 6 – Thực hành: Đo tốc độ')).toBe(false);
    expect(matchesQuery('   ', 'bất kì')).toBe(true);
  });
});

describe('Bài mở rộng', () => {
  it('đúng 3 bài mở rộng (chuẩn độ, pin điện hóa, lực cản – lực nâng), tên ngắn không còn tiền tố [ … ]', () => {
    const ext = BUILTIN_PLUGINS.filter(isExtensionLesson);
    expect(ext.map((p) => p.id).length).toBe(3);
    for (const p of BUILTIN_PLUGINS) expect(p.shortTitle.startsWith('[')).toBe(false);
  });
  it('tiêu đề phiếu không ghi "10" cho bài mở rộng', () => {
    expect(sheetHeading('Phiếu thí nghiệm', { subject: 'chemistry', sgkRef: 'Mở rộng từ Hóa học 10' })).toBe('Phiếu thí nghiệm Hóa học (mở rộng)');
    expect(sheetHeading('Phiếu thí nghiệm', { subject: 'physics', sgkRef: 'Vật lí 10 – Bài 6' })).toBe('Phiếu thí nghiệm Vật lí 10');
  });
});

describe('Khung hình theo tỉ lệ màn hình', () => {
  it('khung rộng hơn thiết kế → không lùi camera', () => {
    expect(framingFactor(1.8, 45)).toBe(1);
    expect(framingFactor(DEFAULT_DESIGN_ASPECT, 45)).toBeCloseTo(1, 6);
  });
  it('khung hẹp → lùi theo tỉ lệ, tối đa ×2,2', () => {
    expect(framingFactor(DEFAULT_DESIGN_ASPECT / 2, 45)).toBeCloseTo(2, 6);
    expect(framingFactor(0.2, 45)).toBe(MAX_PULLBACK);
    // Lõi 3D đã nới góc nhìn dọc → cần lùi ít hơn
    expect(framingFactor(1, 55)).toBeLessThan(framingFactor(1, 45));
  });
  it('lùi dọc hướng nhìn, giữ điểm nhìn', () => {
    const p = pulledBackPosition(new THREE.Vector3(0, 1, 2), new THREE.Vector3(0, 0, 0), 1.5);
    expect(p.toArray()).toEqual([0, 1.5, 3]);
  });
  it('cảnh máng nghiêng cần khung rộng hơn mặc định', () => {
    expect(designAspectOf({ sceneTemplate: 'track', sceneOptions: { rig: 'mc964' } })).toBeGreaterThan(DEFAULT_DESIGN_ASPECT);
    expect(designAspectOf({ sceneTemplate: 'beaker', sceneOptions: {} })).toBe(DEFAULT_DESIGN_ASPECT);
  });
});
