// ============================================================
//  client-docs.js — תיעוד ה-API בתוך האתר (אותו דף כמו /otp/docs)
// ============================================================
export const DocsView = {
    async render(el) {
        el.innerHTML = `<div class="page-head">
                <div><h2><i class="fas fa-book"></i> תיעוד API</h2><p>למתכנתים ול-AI — אפשר לשלוח את הקישור כמו שהוא</p></div>
                <div class="actions"><a class="btn btn-outline" href="/otp/llms.txt" target="_blank"><i class="fas fa-robot"></i> גרסה ל-AI</a>
                    <a class="btn btn-primary" href="/otp/docs" target="_blank"><i class="fas fa-external-link-alt"></i> פתיחה בחלון</a></div></div>
            <iframe src="/otp/docs?embed=1" title="תיעוד" style="width:100%;height:calc(100vh - 190px);min-height:500px;border:0;background:transparent"></iframe>`;
    }
};
