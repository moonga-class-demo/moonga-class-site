// 상담 신청을 에어테이블 '상담신청' 표에 저장합니다.
// 환경 변수: AIRTABLE_TOKEN, AIRTABLE_BASE_ID
const TABLE_NAME = '상담신청';

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'POST만 가능해요.' });
  }

  const token = process.env.AIRTABLE_TOKEN;
  const baseId = process.env.AIRTABLE_BASE_ID;
  if (!token || !baseId) {
    return res.status(500).json({ error: '서버 설정이 아직 안 되어 있어요.' });
  }

  // 본문 읽기 (JSON 객체 또는 문자열 모두 처리)
  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { body = {}; }
  }
  body = body || {};

  // 숨김 칸이 채워져 있으면 자동 프로그램으로 보고 조용히 성공 처리
  if (body.website) return res.status(200).json({ ok: true });

  const name = String(body.name || '').trim().slice(0, 50);
  const phone = String(body.phone || '').trim().slice(0, 30);
  const message = String(body.message || '').trim().slice(0, 2000);

  if (!name || !phone || !message) {
    return res.status(400).json({ error: '이름, 연락처, 문의내용을 모두 적어 주세요.' });
  }

  try {
    const url = `https://api.airtable.com/v0/${encodeURIComponent(baseId)}/${encodeURIComponent(TABLE_NAME)}`;
    const resp = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        fields: { 이름: name, 연락처: phone, 문의내용: message }
      })
    });

    if (!resp.ok) {
      const detail = await resp.text();
      console.error('Airtable error', resp.status, detail);
      return res.status(502).json({ error: '저장하지 못했어요. 잠시 뒤 다시 해 주세요.' });
    }

    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('Submit error', err);
    return res.status(500).json({ error: '문제가 생겼어요. 잠시 뒤 다시 해 주세요.' });
  }
};
