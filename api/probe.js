module.exports = async (req, res) => {
  const raw = process.env.DATA_GO_KR_KEY || "";
  const key = raw.includes("%") ? decodeURIComponent(raw) : raw;
  const eps = ["RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev", "RTMSDataSvcAptTrade/getRTMSDataSvcAptTrade", "RTMSDataSvcAptRent/getRTMSDataSvcAptRent", "RTMSDataSvcAptRentDev/getRTMSDataSvcAptRentDev"];
  const out = { keyLength: key.length };
  for (const e of eps) {
    try {
      const r = await fetch(`https://apis.data.go.kr/1613000/${e}?serviceKey=${encodeURIComponent(key)}&LAWD_CD=11680&DEAL_YMD=202511&numOfRows=1&pageNo=1`);
      const t = await r.text();
      out[e] = { status: r.status, body: t.replace(/\s+/g, " ").slice(0, 140) };
    } catch (x) { out[e] = String(x).slice(0, 80); }
  }
  res.status(200).json(out);
};
