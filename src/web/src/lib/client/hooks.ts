"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./util";

/** 주기적으로 다시 읽는 조회 (금고 잔액·주문 상태는 캐시하지 않는다 — api/README §2). */
export function usePolling<T>(path: string | null, intervalMs: number) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const pathRef = useRef(path);
  pathRef.current = path;
  // 요청 번호: 응답이 늦게 도착해도(앞 요청이 뒤 요청보다 늦게 끝남) 더 새 요청의 결과를 덮어쓰지 않는다 (Codex 4f).
  const issued = useRef(0);
  const applied = useRef(0);

  const reload = useCallback(async () => {
    const p = pathRef.current;
    if (!p) return;
    const my = ++issued.current;
    setLoading(true);
    try {
      const d = await api<T>(p);
      if (pathRef.current === p && my > applied.current) {
        applied.current = my;
        setData(d);
        setError(null);
      }
    } catch (e) {
      if (pathRef.current === p && my > applied.current) setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setData(null);
    if (!path) return;
    void reload();
    if (!intervalMs) return;
    const t = setInterval(() => void reload(), intervalMs);
    return () => clearInterval(t);
  }, [path, intervalMs, reload]);

  return { data, error, loading, reload };
}

/** 1초마다 바뀌는 현재 시각(초). */
export function useNow(): number {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 500);
    return () => clearInterval(t);
  }, []);
  return now;
}
