// USD → MNT ханш (нээлттэй эх сурвалж, 1 цаг кэшлэнэ). Авч чадахгүй бол null — таамаг ханш хэрэглэхгүй.
export async function getUsdRate(): Promise<number | null> {
  try {
    const r = await fetch('https://open.er-api.com/v6/latest/USD', { signal: AbortSignal.timeout(5000), next: { revalidate: 3600 } });
    const d = await r.json();
    const rate = Number(d?.rates?.MNT);
    return Number.isFinite(rate) && rate > 1000 ? rate : null;
  } catch {
    return null;
  }
}
