// Vercel 서버 함수: 폼에서 받은 내용을 Airtable '상담신청' 표에 저장합니다.
module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "POST만 가능해요." });
  }

  const { AIRTABLE_TOKEN, AIRTABLE_BASE_ID } = process.env;
  if (!AIRTABLE_TOKEN || !AIRTABLE_BASE_ID) {
    return res.status(500).json({ error: "서버 설정이 아직 안 되어 있어요." });
  }

  const body = req.body || {};
  const name = String(body.name || "").trim().slice(0, 50);
  const phone = String(body.phone || "").trim().slice(0, 30);
  const message = String(body.message || "").trim().slice(0, 2000);

  if (!name || !phone || !message) {
    return res.status(400).json({ error: "이름, 연락처, 문의 내용을 모두 적어 주세요." });
  }

  const url =
    "https://api.airtable.com/v0/" +
    encodeURIComponent(AIRTABLE_BASE_ID) +
    "/" +
    encodeURIComponent("상담신청");

  try {
    const r = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + AIRTABLE_TOKEN,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        fields: { 이름: name, 연락처: phone, 문의내용: message },
      }),
    });

    if (!r.ok) {
      console.error("Airtable 오류:", r.status, await r.text());
      return res.status(502).json({ error: "저장에 실패했어요. 잠시 후 다시 시도해 주세요." });
    }

    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "서버 오류가 났어요." });
  }
};
