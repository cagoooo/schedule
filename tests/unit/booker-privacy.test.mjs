/**
 * 預約者姓名去識別化測試 (maskBookerName)
 * 確保前台顯示一律保護老師個資（如 黃大楊 → 黃O楊），同時不破壞處室、班級與稱謂可讀性
 */
import { describe, it, expect } from 'vitest';
import { loadApp } from './app-loader.mjs';

const { maskBookerName } = loadApp();

describe('maskBookerName', () => {
    it('三字中文姓名遮罩中間字為 O', () => {
        expect(maskBookerName('黃大楊')).toBe('黃O楊');
        expect(maskBookerName('  陳美玲  ')).toBe('陳O玲');
    });

    it('二字中文姓名保留姓氏、遮罩名', () => {
        expect(maskBookerName('黃楊')).toBe('黃O');
        expect(maskBookerName('林森')).toBe('林O');
    });

    it('四字以上中文姓名（含複姓與原住民名）保留首尾字', () => {
        expect(maskBookerName('歐陽小明')).toBe('歐OO明');
        expect(maskBookerName('巴奈・庫穗')).toBe('巴OOO穗');
    });

    it('單字、空值與系統預設佔位字維持安全輸出', () => {
        expect(maskBookerName('黃')).toBe('黃');
        expect(maskBookerName('')).toBe('');
        expect(maskBookerName('   ')).toBe('');
        expect(maskBookerName(null)).toBe('');
        expect(maskBookerName(undefined)).toBe('');
        expect(maskBookerName('未知')).toBe('未知');
        expect(maskBookerName('其他使用者')).toBe('其他使用者');
    });

    it('帶稱謂（老師／組長／主任等）只遮罩姓名本體，保留稱謂', () => {
        expect(maskBookerName('黃老師')).toBe('黃老師');
        expect(maskBookerName('黃大楊老師')).toBe('黃O楊老師');
        expect(maskBookerName('黃楊主任')).toBe('黃O主任');
        expect(maskBookerName('陳美玲組長')).toBe('陳O玲組長');
    });

    it('校內處室、單位與班級代碼保留原樣不誤遮', () => {
        expect(maskBookerName('教務處')).toBe('教務處');
        expect(maskBookerName('資訊組')).toBe('資訊組');
        expect(maskBookerName('輔導室')).toBe('輔導室');
        expect(maskBookerName('三年甲班')).toBe('三年甲班');
        expect(maskBookerName('301')).toBe('301');
        expect(maskBookerName('502班')).toBe('502班');
        expect(maskBookerName('六年級')).toBe('六年級');
    });

    it('複合格式（班級＋姓名、括號備註、多人聯名）分別正確處理', () => {
        expect(maskBookerName('301 黃大楊')).toBe('301 黃O楊');
        expect(maskBookerName('301黃大楊')).toBe('301黃O楊');
        expect(maskBookerName('黃大楊301')).toBe('黃O楊301');
        expect(maskBookerName('黃大楊(資訊組)')).toBe('黃O楊(資訊組)');
        expect(maskBookerName('黃大楊（501）')).toBe('黃O楊（501）');
        expect(maskBookerName('黃大楊、陳美玲')).toBe('黃O楊、陳O玲');
        expect(maskBookerName('黃大楊/陳美玲')).toBe('黃O楊/陳O玲');
    });

    it('英文姓名遮罩中間字母', () => {
        expect(maskBookerName('David')).toBe('D***d');
        expect(maskBookerName('Al')).toBe('A*');
        expect(maskBookerName('Mary Chen')).toBe('M**y C**n');
    });

    it('重複遮罩具冪等性且不會切壞 Unicode 代理對', () => {
        expect(maskBookerName('黃O楊')).toBe('黃O楊');
        expect(maskBookerName(maskBookerName('歐陽小明'))).toBe('歐OO明');
        expect(maskBookerName('黃𠮷楊')).toBe('黃O楊');
    });
});
