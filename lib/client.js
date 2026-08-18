// dsh-quota-pill — browser half.
//
// Fork of dsh-deepseek-quota (MIT, yingjunnan) with UX upgrades:
//   - collapsed by default: a compact pill (status dot + balance) that does
//     not block the composer; click to expand the full card;
//   - draggable: press and drag anywhere (position persisted in localStorage,
//     edge-snap within 24px, re-clamped into the viewport on expand);
//   - double-click resets the position to the default bottom-right corner;
//   - state-aware chevron: ▲ on the collapsed pill, ▼ on the expanded header;
//   - expand/collapse fade+slide animation (no extra deps);
//   - balance delta arrows vs. the previous poll, DeepSeek peak-rate badge,
//     low-balance warning colors (orange < ¥5, red < ¥1, breathing dot);
//   - Esc collapses the card; formula tooltip flips with the card position.
window.__ModuleLoader__.load({
	id: "dsh-quota-pill",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react = require("react");
		let jsxRuntime = require("react/jsx-runtime");
		const { useState, useEffect, useCallback, useRef } = react;
		const { jsx, jsxs, Fragment } = jsxRuntime;

		// ---- constants -------------------------------------------------
		const POLL_MS = 60 * 1000;
		const BALANCE_PATH = "/api/deepseek-balance";
		const POS_STORAGE_KEY = "dsh-quota-pill-pos";
		const EXPANDED_W = 240;
		const EXPANDED_H = 150;
		const EDGE = 8;
		const DRAG_THRESHOLD = 4;
		const SNAP_DISTANCE = 24;
		const DBLCLICK_MS = 300;
		const CLICK_DELAY_MS = 340;
		const ANIM_MS = 140;
		const COLLAPSE_MS = 110;
		const LOW_BALANCE_WARN = 5;
		const LOW_BALANCE_DANGER = 1;

		// ---- small helpers ---------------------------------------------
		function currencySymbol(code) {
			switch (code) {
				case "CNY": return "¥";
				case "USD": return "$";
				case "EUR": return "€";
				case "JPY": return "¥";
				case "HKD": return "HK$";
				default: return code ? code + " " : "";
			}
		}

		// 金额统一两位小数（¥0.00），杜绝浮点长尾（如 0.10000000000000853）。
		function formatMoney(value, currency) {
			const symbol = currencySymbol(currency);
			const n = Number(value);
			if (!Number.isFinite(n)) return symbol + "0.00";
			if (Math.abs(n) < 0.005) return symbol + "0.00";
			return symbol + n.toFixed(2);
		}

		function formatBalance(value, currency) {
			return formatMoney(value, currency);
		}

		function formatCost(value, currency) {
			return formatMoney(value, currency);
		}

		function formatTokens(value) {
			return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
		}

		function formatRate(rate) {
			const n = rate >= 1 ? rate.toFixed(2) : rate.toFixed(3);
			return "¥" + n + "/M";
		}

		function formatTime(date) {
			const hh = String(date.getHours()).padStart(2, "0");
			const mm = String(date.getMinutes()).padStart(2, "0");
			const ss = String(date.getSeconds()).padStart(2, "0");
			return hh + ":" + mm + ":" + ss;
		}

		function isPeakNow() {
			try {
				const parts = new Intl.DateTimeFormat("en-US", {
					timeZone: "Asia/Shanghai",
					hour12: false,
					hour: "numeric"
				}).formatToParts(new Date());
				const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "0") % 24;
				return (hour >= 9 && hour < 12) || (hour >= 14 && hour < 18);
			} catch {
				return false;
			}
		}

		function lowBalanceColor(total) {
			if (!Number.isFinite(total)) return null;
			if (total < LOW_BALANCE_DANGER) return "var(--dsw-alias-state-error-primary)";
			if (total < LOW_BALANCE_WARN) return "var(--dsw-alias-state-warning-primary, #f5a524)";
			return null;
		}

		async function fetchBalance() {
			const res = await fetch(BALANCE_PATH, { cache: "no-store" });
			let body = null;
			try {
				body = await res.json();
			} catch {}
			if (!res.ok) {
				const message =
					body && typeof body.message === "string"
						? body.message
						: "请求失败（HTTP " + res.status + "）";
				const error = new Error(message);
				error.code = body && typeof body.error === "string" ? body.error : "http-" + res.status;
				throw error;
			}
			const payload = body && typeof body === "object" && body.balance ? body.balance : body;
			const todayConsumed =
				body && typeof body === "object" && typeof body.todayConsumed === "number"
					? body.todayConsumed
					: null;
			return { payload, todayConsumed };
		}

		// ---- inline styles ---------------------------------------------
		const card = {
			position: "fixed",
			right: 16,
			bottom: 16,
			zIndex: 30,
			pointerEvents: "auto",
			boxSizing: "border-box",
			width: 240,
			borderRadius: 12,
			border: "1px solid var(--dsw-alias-border-l2)",
			background: "var(--dsw-alias-bg-overlay)",
			boxShadow: "0 4px 16px rgba(0, 0, 0, 0.16)",
			color: "var(--dsw-alias-label-primary)",
			fontSize: 12,
			lineHeight: "18px",
			padding: "8px 10px",
			display: "flex",
			flexDirection: "column",
			gap: 2,
			touchAction: "none",
			userSelect: "none",
			transition: "opacity 140ms ease, transform 140ms ease"
		};

		const pill = {
			...card,
			width: "auto",
			minWidth: 0,
			padding: "5px 10px",
			cursor: "grab",
			borderRadius: 999,
			flexDirection: "row",
			alignItems: "center",
			gap: 6,
			userSelect: "none"
		};

		const headerRow = {
			display: "flex",
			alignItems: "center",
			gap: 6,
			height: 20,
			cursor: "grab"
		};

		const title = {
			flex: 1,
			minWidth: 0,
			display: "flex",
			alignItems: "center",
			gap: 6,
			fontWeight: 600,
			whiteSpace: "nowrap",
			overflow: "hidden",
			textOverflow: "ellipsis"
		};

		const refreshButton = {
			flex: "none",
			display: "inline-flex",
			alignItems: "center",
			justifyContent: "center",
			width: 20,
			height: 20,
			border: 0,
			borderRadius: 6,
			padding: 0,
			background: "transparent",
			color: "var(--dsw-alias-label-secondary)",
			cursor: "pointer",
			transition: "background 100ms ease, color 100ms ease"
		};

		const balanceRow = {
			display: "flex",
			alignItems: "baseline",
			gap: 6
		};

		const balanceValue = {
			fontSize: 20,
			lineHeight: "26px",
			fontWeight: 700,
			fontVariantNumeric: "tabular-nums",
			whiteSpace: "nowrap",
			transition: "color 200ms ease"
		};

		const statusChip = {
			flex: "none",
			borderRadius: 999,
			padding: "0 6px",
			fontSize: 10,
			lineHeight: "16px"
		};

		const peakChip = {
			flex: "none",
			borderRadius: 999,
			padding: "0 6px",
			fontSize: 10,
			lineHeight: "16px",
			color: "#b45309",
			background: "rgba(245, 165, 36, 0.16)",
			fontWeight: 600,
			cursor: "help"
		};

		const deltaStyle = {
			fontSize: 11,
			lineHeight: "16px",
			fontWeight: 600,
			fontVariantNumeric: "tabular-nums",
			whiteSpace: "nowrap"
		};

		const consumedRow = {
			display: "flex",
			alignItems: "center",
			gap: 4,
			color: "var(--dsw-alias-label-secondary)",
			fontSize: 11,
			lineHeight: "16px",
			fontVariantNumeric: "tabular-nums",
			whiteSpace: "nowrap"
		};

		const convCostRow = {
			display: "flex",
			alignItems: "center",
			gap: 4,
			color: "var(--dsw-alias-label-primary)",
			fontSize: 12,
			lineHeight: "18px",
			fontWeight: 600,
			fontVariantNumeric: "tabular-nums",
			whiteSpace: "nowrap"
		};

		const convCostLabel = {
			color: "var(--dsw-alias-label-secondary)",
			fontWeight: 400
		};

		const infoIcon = {
			flex: "none",
			display: "inline-flex",
			alignItems: "center",
			justifyContent: "center",
			width: 14,
			height: 14,
			borderRadius: "50%",
			color: "var(--dsw-alias-label-secondary)",
			cursor: "help",
			verticalAlign: "middle"
		};

		const tipBox = {
			position: "absolute",
			bottom: "calc(100% + 8px)",
			right: 0,
			zIndex: 40,
			boxSizing: "border-box",
			width: 310,
			borderRadius: 10,
			border: "1px solid var(--dsw-alias-border-l2)",
			background: "var(--dsw-alias-bg-overlay)",
			boxShadow: "0 8px 24px rgba(0, 0, 0, 0.18)",
			padding: "8px 10px",
			fontSize: 11,
			lineHeight: "18px",
			color: "var(--dsw-alias-label-primary)",
			display: "flex",
			flexDirection: "column",
			gap: 2
		};

		const tipTitle = {
			fontWeight: 600,
			fontSize: 12,
			lineHeight: "18px",
			marginBottom: 2,
			fontVariantNumeric: "tabular-nums"
		};

		const tipRow = {
			display: "flex",
			alignItems: "baseline",
			justifyContent: "space-between",
			gap: 8,
			fontVariantNumeric: "tabular-nums"
		};

		const tipLabel = {
			color: "var(--dsw-alias-label-secondary)",
			flex: "none",
			whiteSpace: "nowrap"
		};

		const tipFormula = {
			color: "var(--dsw-alias-label-primary)",
			textAlign: "right",
			overflow: "hidden",
			textOverflow: "ellipsis",
			whiteSpace: "nowrap"
		};

		const tipFooter = {
			color: "var(--dsw-alias-label-secondary)",
			fontSize: 10,
			lineHeight: "16px",
			marginTop: 2,
			borderTop: "1px solid var(--dsw-alias-border-l1)",
			paddingTop: 4
		};

		const metaRow = {
			display: "flex",
			alignItems: "center",
			gap: 4,
			fontVariantNumeric: "tabular-nums"
		};

		const metaItem = {
			color: "var(--dsw-alias-label-secondary)",
			fontSize: 11,
			lineHeight: "16px",
			whiteSpace: "nowrap"
		};

		const updatedRow = {
			color: "var(--dsw-alias-label-tertiary)",
			fontSize: 10,
			lineHeight: "14px",
			fontVariantNumeric: "tabular-nums",
			whiteSpace: "nowrap"
		};

		const errorText = {
			color: "var(--dsw-alias-state-error-primary)",
			fontSize: 11,
			lineHeight: "16px",
			wordBreak: "break-all"
		};

		const loadingText = {
			color: "var(--dsw-alias-label-secondary)",
			fontSize: 12,
			lineHeight: "18px"
		};

		// ---- the widget -------------------------------------------------
		function DeepSeekQuotaBadge(props) {
			const useSessions = props.useSessions;
			const [data, setData] = useState(null);
			const [phase, setPhase] = useState("loading"); // loading | ready | error
			const [message, setMessage] = useState("");
			const [updatedAt, setUpdatedAt] = useState(null);
			const [spinning, setSpinning] = useState(false);
			const [conversation, setConversation] = useState(null);
			const [tipOpen, setTipOpen] = useState(false);
			const [collapsed, setCollapsed] = useState(true);
			const [cardMounted, setCardMounted] = useState(false);
			const [fadeIn, setFadeIn] = useState(false);
			const [pos, setPos] = useState(null);
			const [dragging, setDragging] = useState(false);
			const [hovered, setHovered] = useState(false);
			const [snapAnim, setSnapAnim] = useState(false);
			const [balanceDelta, setBalanceDelta] = useState(null); // { sign, amount }
			const [todayDelta, setTodayDelta] = useState(null);
			const mounted = useRef(true);
			const cardRef = useRef(null);
			const dragState = useRef(null);
			const pendingClick = useRef(null);
			const prevTotal = useRef(null);
			const prevToday = useRef(null);
			const collapseTimer = useRef(null);
			const snapTimer = useRef(null);
			const peak = useRef(isPeakNow());

			// 注入呼吸动画与按钮 hover 样式（一次性）。
			useEffect(() => {
				if (document.getElementById("dsh-quota-pill-styles")) return;
				const el = document.createElement("style");
				el.id = "dsh-quota-pill-styles";
				el.textContent = [
					"@keyframes dsh-quota-pill-breathe { 0%,100% { opacity: 1 } 50% { opacity: .3 } }",
					".dsh-quota-pill-btn:hover { background: var(--dsw-alias-interactive-bg-hover) !important; color: var(--dsw-alias-label-primary) !important; }"
				].join("\n");
				document.head.appendChild(el);
			}, []);

			// 初始化位置：读取 localStorage。
			useEffect(() => {
				try {
					const saved = JSON.parse(localStorage.getItem(POS_STORAGE_KEY) || "null");
					if (saved && typeof saved === "object") {
						if (Number.isFinite(saved.xPct) && Number.isFinite(saved.yPct)) {
							// 新格式：百分比，直接使用（0~1 天然在视口内）。
							setPos({ xPct: Math.min(Math.max(0, saved.xPct), 1), yPct: Math.min(Math.max(0, saved.yPct), 1) });
						} else if (Number.isFinite(saved.left) && Number.isFinite(saved.top)) {
							// 旧格式：绝对像素 → 迁移为百分比。
							setPos({
								xPct: window.innerWidth > 0 ? saved.left / window.innerWidth : 0,
								yPct: window.innerHeight > 0 ? saved.top / window.innerHeight : 0
							});
						}
					}
				} catch {}
			}, []);

			function collapse() {
				setFadeIn(false);
				if (collapseTimer.current) clearTimeout(collapseTimer.current);
				collapseTimer.current = setTimeout(() => {
					setCardMounted(false);
					setCollapsed(true);
					setTipOpen(false);
				}, COLLAPSE_MS);
			}

			function expand() {
				setCollapsed(false);
				setCardMounted(true);
				setFadeIn(false);
			}

			// 窗口尺寸变化：位置是视口百分比，天然跟随；这里仅触发一次重渲染让像素值刷新。
			useEffect(() => {
				const onResize = () => setPos((prev) => (prev === null ? prev : { ...prev }));
				window.addEventListener("resize", onResize);
				return () => window.removeEventListener("resize", onResize);
			}, []);

			// 展开动画：卡片挂载后下一帧淡入 + 上移归位。
			useEffect(() => {
				if (!collapsed && cardMounted) {
					const raf = requestAnimationFrame(() => {
						requestAnimationFrame(() => setFadeIn(true));
					});
					return () => cancelAnimationFrame(raf);
				}
				return void 0;
			}, [collapsed, cardMounted]);

			// Esc 收起。
			useEffect(() => {
				if (collapsed || !cardMounted) return;
				const onKey = (e) => {
					if (e.key === "Escape") collapse();
				};
				window.addEventListener("keydown", onKey);
				return () => window.removeEventListener("keydown", onKey);
			}, [collapsed, cardMounted]);

			// 复位到默认右下角。
			function resetPos() {
				try { localStorage.removeItem(POS_STORAGE_KEY); } catch {}
				setSnapAnim(true);
				if (snapTimer.current) clearTimeout(snapTimer.current);
				snapTimer.current = setTimeout(() => setSnapAnim(false), 220);
				setPos(null);
			}

			// 当前位置：相对位置（视口百分比）→ 渲染为像素。
			// 渲染时按实际元素尺寸重新 clamp：右下角贴边后缩小窗口，
			// 百分比锚定的是左上角，右/下边缘会随视口收缩而溢出，必须收敛回视口内。
			const stylePos = (() => {
				if (pos === null) return { right: 16, bottom: 16 };
				if (Number.isFinite(pos.xPct)) {
					const elNow = cardRef.current;
					const wNow = elNow ? elNow.offsetWidth : (collapsed ? 120 : EXPANDED_W);
					const hNow = elNow ? elNow.offsetHeight : (collapsed ? 32 : EXPANDED_H);
					const left = Math.min(
						Math.max(0, pos.xPct * window.innerWidth),
						Math.max(0, window.innerWidth - wNow - EDGE)
					);
					const top = Math.min(
						Math.max(0, pos.yPct * window.innerHeight),
						Math.max(0, window.innerHeight - hNow - EDGE)
					);
					return { left, top, right: "auto", bottom: "auto" };
				}
				// 防御：遗留像素格式（不应出现，避免 NaN）。
				return { left: pos.left, top: pos.top, right: "auto", bottom: "auto" };
			})();

			// tip 方向：卡片在上半屏时向下弹，否则向上弹。
			const tipDirection = pos !== null && (pos.yPct ?? 0.5) < 0.5 ? "down" : "up";

			// 展开时卡片比胶囊大：若之前贴底/贴边停放，展开后可能溢出，重新 clamp。
			useEffect(() => {
				if (collapsed || pos === null) return;
				const el = cardRef.current;
				if (!el) return;
				const w = el.offsetWidth || EXPANDED_W;
				const h = el.offsetHeight || EXPANDED_H;
				const maxLeft = Math.max(0, window.innerWidth - w - EDGE);
				const maxTop = Math.max(0, window.innerHeight - h - EDGE);
				const pxLeft = pos.xPct * window.innerWidth;
				const pxTop = pos.yPct * window.innerHeight;
				if (pxLeft > maxLeft || pxTop > maxTop) {
					setPos({
						xPct: window.innerWidth > 0 ? Math.min(pxLeft, maxLeft) / window.innerWidth : pos.xPct,
						yPct: window.innerHeight > 0 ? Math.min(pxTop, maxTop) / window.innerHeight : pos.yPct
					});
				}
			}, [collapsed, pos === null]);

			// 按当前实际元素尺寸 clamp 到视口内。
			const clampPos = (left, top) => {
				const el = cardRef.current;
				const w = el ? el.offsetWidth : EXPANDED_W;
				const h = el ? el.offsetHeight : EXPANDED_H;
				return {
					left: Math.min(Math.max(0, left), Math.max(0, window.innerWidth - w - EDGE)),
					top: Math.min(Math.max(0, top), Math.max(0, window.innerHeight - h - EDGE))
				};
			};

			// 边缘吸附：距四边 < 24px 即贴边。
			const snapPos = (left, top, w, h) => {
				let x = left;
				let y = top;
				if (x < SNAP_DISTANCE) x = EDGE;
				else if (window.innerWidth - (x + w) < SNAP_DISTANCE) x = window.innerWidth - w - EDGE;
				if (y < SNAP_DISTANCE) y = EDGE;
				else if (window.innerHeight - (y + h) < SNAP_DISTANCE) y = window.innerHeight - h - EDGE;
				return { left: x, top: y };
			};

			const onPointerDown = (e) => {
				if (e.button !== 0 && e.pointerType === "mouse") return;
				if (e.target && typeof e.target.closest === "function" && e.target.closest("button")) return;
				const el = cardRef.current;
				if (!el) return;
				const rect = el.getBoundingClientRect();
				dragState.current = {
					startX: e.clientX,
					startY: e.clientY,
					baseLeft: pos === null ? rect.left : pos.xPct * window.innerWidth,
					baseTop: pos === null ? rect.top : pos.yPct * window.innerHeight,
					moved: false
				};
				try { el.setPointerCapture(e.pointerId); } catch {}
				setDragging(true);
			};

			const onPointerMove = (e) => {
				const d = dragState.current;
				if (!d) return;
				const dx = e.clientX - d.startX;
				const dy = e.clientY - d.startY;
				if (!d.moved && (Math.abs(dx) > DRAG_THRESHOLD || Math.abs(dy) > DRAG_THRESHOLD)) {
					d.moved = true;
				}
				if (!d.moved) return;
				const dragPx = clampPos(d.baseLeft + dx, d.baseTop + dy);
				setPos({
					xPct: window.innerWidth > 0 ? dragPx.left / window.innerWidth : 0,
					yPct: window.innerHeight > 0 ? dragPx.top / window.innerHeight : 0
				});
			};

			const onPointerUp = (e) => {
				const d = dragState.current;
				dragState.current = null;
				setDragging(false);
				if (!d) return;
				try {
					const el = cardRef.current;
					if (el && el.hasPointerCapture && el.hasPointerCapture(e.pointerId)) {
						el.releasePointerCapture(e.pointerId);
					}
				} catch {}
				if (!d.moved) {
					// 点击 vs 双击：双击复位位置，单击切换展开/收起。
					const now = Date.now();
					if (pendingClick.current && now - pendingClick.current.time < DBLCLICK_MS) {
						clearTimeout(pendingClick.current.timer);
						pendingClick.current = null;
						resetPos();
						return;
					}
					pendingClick.current = {
						time: now,
						timer: setTimeout(() => {
							pendingClick.current = null;
							if (collapsed) expand();
							else collapse();
						}, CLICK_DELAY_MS)
					};
					return;
				}
				// 拖动结束：最终位置 + 边缘吸附 + 持久化。
				const el = cardRef.current;
				const w = el ? el.offsetWidth : EXPANDED_W;
				const h = el ? el.offsetHeight : EXPANDED_H;
				const rawLeft = d.baseLeft + (e.clientX - d.startX);
				const rawTop = d.baseTop + (e.clientY - d.startY);
				const clamped = clampPos(rawLeft, rawTop);
				const finalPos = snapPos(clamped.left, clamped.top, w, h);
				setSnapAnim(true);
				if (snapTimer.current) clearTimeout(snapTimer.current);
				snapTimer.current = setTimeout(() => setSnapAnim(false), 220);
				const relPos = {
					xPct: window.innerWidth > 0 ? finalPos.left / window.innerWidth : 0,
					yPct: window.innerHeight > 0 ? finalPos.top / window.innerHeight : 0
				};
				setPos(relPos);
				try { localStorage.setItem(POS_STORAGE_KEY, JSON.stringify(relPos)); } catch {}
			};

			// 当前会话 id。
			const currentSessionId = typeof useSessions === "function" ? useSessions((s) => s.current) : void 0;

			// 轮询当前对话费用。
			useEffect(() => {
				if (currentSessionId === void 0) {
					setConversation(null);
					return;
				}
				let cancelled = false;
				const loadCost = async () => {
					try {
						const res = await fetch("/api/deepseek-session-cost?sessionId=" + encodeURIComponent(currentSessionId), { cache: "no-store" });
						const body = await res.json();
						if (cancelled || body === null || typeof body !== "object" || body.ok !== true) return;
						setConversation(body);
					} catch {}
				};
				loadCost();
				const timer = setInterval(loadCost, 5000);
				return () => {
					cancelled = true;
					clearInterval(timer);
				};
			}, [currentSessionId]);

			const load = useCallback(async () => {
				setSpinning(true);
				try {
					const result = await fetchBalance();
					if (!mounted.current) return;
					const payload = result.payload;
					const total = payload && Array.isArray(payload.balance_infos)
						? Number(payload.balance_infos[0]?.total_balance)
						: NaN;
					// 余额增减对比。
					if (prevTotal.current !== null && Number.isFinite(total) && Number.isFinite(prevTotal.current)) {
						const diff = total - prevTotal.current;
						setBalanceDelta(Math.abs(diff) >= 0.0001 ? { sign: diff > 0 ? 1 : -1, amount: Math.abs(diff) } : null);
					}
					prevTotal.current = total;
					// 今日消费增量。
					if (prevToday.current !== null && result.todayConsumed !== null && prevToday.current !== null) {
						const diff = result.todayConsumed - prevToday.current;
						setTodayDelta(diff >= 0.0001 ? diff : null);
					}
					prevToday.current = result.todayConsumed;
					peak.current = isPeakNow();
					setData(result);
					setPhase("ready");
					setMessage("");
					setUpdatedAt(new Date());
				} catch (error) {
					if (!mounted.current) return;
					setPhase("error");
					setMessage(error instanceof Error ? error.message : String(error));
				} finally {
					if (mounted.current) setSpinning(false);
				}
			}, []);

			useEffect(() => {
				mounted.current = true;
				load();
				const timer = setInterval(load, POLL_MS);
				return () => {
					mounted.current = false;
					clearInterval(timer);
				};
			}, [load]);

			const payload = data ? data.payload : null;
			const balance = payload && Array.isArray(payload.balance_infos) ? payload.balance_infos[0] : null;
			const available = payload ? payload.is_available !== false : null;
			const currency = balance ? balance.currency : "CNY";
			const totalNum = balance ? Number(balance.total_balance) : NaN;
			const todayConsumed = data ? data.todayConsumed : null;

			const conversationCost = conversation && typeof conversation.cost === "number" ? conversation.cost : null;
			const breakdown = conversation && Array.isArray(conversation.breakdown) ? conversation.breakdown : null;
			const formulaLines = breakdown ? breakdown.filter((b) => b !== null && typeof b === "object" && b.tokens > 0) : [];

			const stateColor =
				phase === "error"
					? "var(--dsw-alias-state-error-primary)"
					: available === false
						? "var(--dsw-alias-state-error-primary)"
						: "var(--dsw-alias-state-success-primary)";

			const lowColor = lowBalanceColor(totalNum);
			const isPeak = peak.current;

			let chip = null;
			if (phase === "ready") {
				chip = jsx("span", {
					style: {
						...statusChip,
						color: stateColor,
						background: "var(--dsw-alias-interactive-bg-hover)"
					},
					children: available === false ? "不可用" : "可用"
				});
			} else if (phase === "error") {
				chip = jsx("span", {
					style: { ...statusChip, color: stateColor },
					children: "错误"
				});
			}

			const dot = jsx("span", {
				style: {
					flex: "none",
					width: 8,
					height: 8,
					borderRadius: "50%",
					background: phase === "loading" ? "var(--dsw-alias-label-secondary)" : stateColor,
					animation: lowColor && phase === "ready" ? "dsh-quota-pill-breathe 1.6s ease-in-out infinite" : void 0
				},
				"aria-hidden": true
			});

			const refreshIcon = jsx("svg", {
				width: 13,
				height: 13,
				viewBox: "0 0 16 16",
				fill: "none",
				style: spinning ? { animation: "dsh-quota-spin 0.8s linear infinite" } : void 0,
				children: jsx("path", {
					d: "M13.5 8a5.5 5.5 0 1 1-1.6-3.9M13.5 1.5v3h-3",
					stroke: "currentColor",
					strokeWidth: 1.5,
					strokeLinecap: "round",
					strokeLinejoin: "round"
				})
			});

			const chevronUp = jsx("svg", {
				width: 12,
				height: 12,
				viewBox: "0 0 16 16",
				fill: "none",
				children: jsx("path", {
					d: "M4 10l4-4 4 4",
					stroke: "currentColor",
					strokeWidth: 1.5,
					strokeLinecap: "round",
					strokeLinejoin: "round"
				})
			});

			const chevronDown = jsx("svg", {
				width: 12,
				height: 12,
				viewBox: "0 0 16 16",
				fill: "none",
				children: jsx("path", {
					d: "M4 6l4 4 4-4",
					stroke: "currentColor",
					strokeWidth: 1.5,
					strokeLinecap: "round",
					strokeLinejoin: "round"
				})
			});

			const pillBalance = balance ? formatBalance(balance.total_balance, currency) : phase === "error" ? "⚠" : "…";
			const pillTitle = collapsed
				? dragging
					? "拖动到任意位置"
					: "点击展开 DeepSeek 额度卡片 · 双击复位 · 可拖动"
				: "DeepSeek API 额度（Esc 收起 · 可拖动）";

			// 拖动/吸附/动画期的 transition 覆盖。
			const dynamicTransition = dragging
				? "none"
				: snapAnim
					? "left 180ms ease, top 180ms ease, opacity 140ms ease, transform 140ms ease"
					: card.transition;

			const containerStyle = {
				...(collapsed ? pill : card),
				...stylePos,
				transition: dynamicTransition,
				opacity: dragging ? 0.85 : void 0,
				boxShadow: dragging
					? "0 8px 28px rgba(0, 0, 0, 0.28)"
					: hovered && collapsed
						? "0 6px 20px rgba(0, 0, 0, 0.22)"
						: void 0,
				cursor: dragging ? "grabbing" : collapsed ? "grab" : "default",
				...(cardMounted && !collapsed
					? { opacity: fadeIn ? 1 : 0, transform: fadeIn ? "translateY(0)" : "translateY(4px)" }
					: {})
			};

			return jsx("div", {
				ref: cardRef,
				role: "status",
				"aria-live": "polite",
				"aria-expanded": collapsed ? "false" : "true",
				"data-plugin": "dsh-quota-pill",
				title: pillTitle,
				style: containerStyle,
				onPointerDown,
				onPointerMove,
				onPointerUp,
				onMouseEnter: () => setHovered(true),
				onMouseLeave: () => setHovered(false),
				children: collapsed && !cardMounted
					? jsxs(Fragment, {
						children: [
							dot,
							jsx("span", {
								style: {
									fontSize: 13,
									lineHeight: "18px",
									fontWeight: 700,
									fontVariantNumeric: "tabular-nums",
									whiteSpace: "nowrap",
									color: lowColor ?? "var(--dsw-alias-label-primary)"
								},
								children: pillBalance
							}),
							jsx("span", {
								style: {
									display: "inline-flex",
									color: "var(--dsw-alias-label-tertiary)"
								},
								children: chevronUp
							})
						]
					})
					: jsxs(Fragment, {
					children: [
						jsxs("div", {
							style: headerRow,
							children: [
								dot,
								jsx("span", { style: title, children: "DeepSeek 额度" }),
								jsx("button", {
									type: "button",
									className: "dsh-quota-pill-btn",
									style: refreshButton,
									"aria-label": "刷新额度",
									title: "刷新",
									disabled: spinning,
									onClick: (e) => { e.stopPropagation(); load(); },
									children: refreshIcon
								}),
								jsx("button", {
									type: "button",
									className: "dsh-quota-pill-btn",
									style: { ...refreshButton, color: "var(--dsw-alias-label-secondary)" },
									"aria-label": "收起卡片",
									title: "收起 (Esc)",
									onClick: (e) => { e.stopPropagation(); collapse(); },
									children: chevronDown
								})
							]
						}),
						phase === "loading"
							? jsx("div", { style: loadingText, children: "加载中…" })
							: phase === "error"
								? jsx("div", {
									style: errorText,
									title: message,
									children: message
								})
								: jsxs(Fragment, {
									children: [
										jsxs("div", {
											style: balanceRow,
											children: [
												jsx("span", {
													style: { ...balanceValue, color: lowColor ?? "var(--dsw-alias-label-primary)" },
													children: balance ? formatBalance(balance.total_balance, currency) : "—"
												}),
												chip,
												isPeak
													? jsx("span", {
														style: peakChip,
														title: "DeepSeek 峰时高价时段（北京时间 9:00-12:00 / 14:00-18:00）",
														children: "峰"
													})
													: null,
												balanceDelta
													? jsx("span", {
														style: {
															...deltaStyle,
															color: balanceDelta.sign > 0
																? "var(--dsw-alias-state-success-primary)"
																: "var(--dsw-alias-label-secondary)"
														},
														children: (balanceDelta.sign > 0 ? "▲" : "▼") + " " + formatBalance(balanceDelta.amount, currency)
													})
													: null
											]
										}),
										currentSessionId !== void 0 && conversationCost !== null
											? jsxs("div", {
												style: convCostRow,
												children: [
													jsx("span", { style: convCostLabel, children: "当前对话费用" }),
													jsx("span", { children: formatCost(conversationCost, currency) }),
													jsx("span", {
														role: "button",
														tabIndex: 0,
														"aria-label": "查看当前对话费用计算公式",
														title: "查看计算公式",
														style: infoIcon,
														onMouseEnter: () => { setTipOpen(true); },
														onMouseLeave: () => { setTipOpen(false); },
														onFocus: () => { setTipOpen(true); },
														onBlur: () => { setTipOpen(false); },
														children: jsx("svg", {
															width: 13,
															height: 13,
															viewBox: "0 0 16 16",
															fill: "none",
															children: jsxs(Fragment, {
																children: [
																	jsx("circle", { cx: 8, cy: 8, r: 6.5, stroke: "currentColor", strokeWidth: 1.3 }),
																	jsx("path", { d: "M8 5v3.6", stroke: "currentColor", strokeWidth: 1.4, strokeLinecap: "round" }),
																	jsx("circle", { cx: 8, cy: 11.2, r: 0.9, fill: "currentColor" })
																]
															})
														})
													})
												]
											})
											: null,
										tipOpen && currentSessionId !== void 0 && conversationCost !== null && formulaLines.length > 0
											? jsx("div", {
												role: "tooltip",
												style: {
													...tipBox,
													...(tipDirection === "down"
														? { top: "calc(100% + 8px)", bottom: "auto" }
														: { bottom: "calc(100% + 8px)", top: "auto" })
												},
												children: jsxs(Fragment, {
													children: [
														jsx("div", { style: tipTitle, children: "当前对话费用 = " + formatCost(conversationCost, currency) }),
														...formulaLines.map((b) => jsxs("div", {
															style: tipRow,
															children: [
																jsx("span", { style: tipLabel, children: b.label }),
																jsx("span", {
																	style: tipFormula,
																	children: formatTokens(b.tokens) + " tok × " + formatRate(b.rate) + " = " + formatCost(b.subtotal, currency)
																})
															]
														}, b.label)),
														jsx("div", {
															style: tipFooter,
															children: "合计 " + formatCost(conversationCost, currency) + " · 按消息时刻官方价格表计价（含峰谷）"
														})
													]
												})
											})
											: null,
										todayConsumed !== null
											? jsx("div", {
												style: consumedRow,
												children: jsxs(Fragment, {
													children: [
														"今日" + (data.todayConsumedSource === "official" ? "已消费" : "约消费") + " " + formatBalance(todayConsumed, currency),
														todayDelta
															? jsx("span", { style: { color: "var(--dsw-alias-label-tertiary)" }, children: "+" + formatBalance(todayDelta, currency) })
															: null
													]
												})
											})
											: null,
										jsxs("div", {
											style: metaRow,
											children: [
												jsx("span", { style: metaItem, children: "赠送 " + (balance ? formatBalance(balance.granted_balance, currency) : "—") }),
												jsx("span", { children: "·" }),
												jsx("span", { style: metaItem, children: "充值 " + (balance ? formatBalance(balance.topped_up_balance, currency) : "—") })
											]
										}),
										updatedAt
											? jsx("div", { style: updatedRow, children: "更新于 " + formatTime(updatedAt) })
											: null
									]
								})
					]
				})
			});
		}

		// ---- client plugin body -----------------------------------------
		const inject = ["slots"];

		function apply(ctx) {
			ctx.slots.inject("shell.overlay", () => ctx.slots.register({
				name: "shell.overlay",
				id: "quota-pill",
				order: 100,
				label: "DeepSeek 额度"
			}, DeepSeekQuotaBadge));
		}

		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	}
});
