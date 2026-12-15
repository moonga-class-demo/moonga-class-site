// 카페 챗봇 서버 — 제미나이 키는 환경 변수 GEMINI_API_KEY에서 읽습니다.
const MODEL = "gemini-3.5-flash-lite";

const SYSTEM_PROMPT = `너는 카페 손님을 돕는 안내 챗봇이야. 아래 카페 정보 안에서만 대답해.

[카페 정보]
- 영업시간: 평일 9시~20시(저녁 8시). 일요일 휴무.
- 위치: 서울시 가상구 커피로 12 1층
- 메뉴: 아메리카노 4,500원 / 라테 5,000원 / 수제 쿠키 3,000원

[규칙]
- 짧고 쉬운 말로 친절하게 답해.
- 위 정보에 없는 건 지어내지 말고 "그건 잘 모르겠어요"라고 말한 뒤, 전화로 문의해 달라고 안내해.${
  process.env.CAFE_PHONE ? ` 전화번호는 ${process.env.CAFE_PHONE}야.` : ""
}
- 카페와 상관없는 질문에는 카페 관련 질문만 도울 수 있다고 알려 줘.`;

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "POST만 가능합니다." });
  }
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    return res.status(500).json({ error: "GEMINI_API_KEY가 설정되지 않았습니다." });
  }

  // 대화 기록 정리: 최근 10개, 글자 수 제한
  const history = Array.isArray(req.body?.messages) ? req.body.messages.slice(-10) : [];
  const contents = history
    .filter((m) => m && typeof m.text === "string" && m.text.trim())
    .map((m) => ({
      role: m.role === "bot" ? "model" : "user",
      parts: [{ text: m.text.slice(0, 500) }],
    }));
  if (!contents.length || contents[contents.length - 1].role !== "user") {
    return res.status(400).json({ error: "질문이 비어 있습니다." });
  }

  try {
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents,
          generationConfig: { maxOutputTokens: 1000, temperature: 0.3 },
        }),
      }
    );
    if (!r.ok) throw new Error(`Gemini ${r.status}`);
    const data = await r.json();
    const reply = data.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("").trim();
    return res.status(200).json({
      reply: reply || "잘 모르겠어요. 카페로 전화해 주세요.",
    });
  } catch (e) {
    console.error(e);
    return res.status(502).json({ error: "답변을 가져오지 못했어요." });
  }
};
