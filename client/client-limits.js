// ============================================================
//  client-limits.js — הגבלות (לקוח)
// ============================================================
import { get, put, $, ok, fail, formData } from './client-app.js';
import { limitsFields } from './client-customers.js';

export const LimitsView = {
    async render(el) {
        const c = await get('/me');
        el.innerHTML = `<div class="card"><h3><i class="fas fa-sliders-h"></i> הגבלות</h3>
                <p class="text-muted" style="margin-bottom:12px">השיחות יוצאות מהמערכת שלך בימות המשיח — כאן קובעים כמה ומתי.</p>
                <form class="form-grid" id="lim" style="grid-template-columns:repeat(3,minmax(0,1fr))">${limitsFields(c)}</form>
                <div class="actions" style="margin-top:14px"><button class="btn btn-primary" id="save"><i class="fas fa-save"></i> שמירה</button></div></div>`;
        $('#save', el).onclick = async () => { try { await put('/me', formData($('#lim', el))); ok('ההגבלות נשמרו'); } catch (e) { fail(e); } };
    }
};
