/* ============================================================
   엔젤투자 절세 계산기 — app.js
   조세특례제한법 제16조(벤처투자조합 출자 등에 대한 소득공제) 기준
   바닐라 JS · 외부 라이브러리 없음 · 브라우저에서만 계산
   ============================================================ */
(function () {
  'use strict';

  var THEME_KEY = 'angel-tax-web-theme';

  // 현행 종합소득세율(소득세법 제55조) + 지방소득세 10% → 실효 한계세율
  var BRACKETS = [
    { id: 'b1', label: '1,400만 원 이하', rate: 6, eff: 6.6 },
    { id: 'b2', label: '1,400~5,000만 원', rate: 15, eff: 16.5 },
    { id: 'b3', label: '5,000~8,800만 원', rate: 24, eff: 26.4 },
    { id: 'b4', label: '8,800만~1.5억', rate: 35, eff: 38.5 },
    { id: 'b5', label: '1.5억~3억', rate: 38, eff: 41.8 },
    { id: 'b6', label: '3억~5억', rate: 40, eff: 44.0 },
    { id: 'b7', label: '5억~10억', rate: 42, eff: 46.2 },
    { id: 'b8', label: '10억 초과', rate: 45, eff: 49.5 }
  ];

  // 조세특례제한법 제16조① 각 호
  var METHODS = {
    fund: {
      name: '개인투자조합 출자', law: '제16조①3호', type: 'bracket',
      hint: '제16조①3호 · 개인투자조합 출자: 3,000만 원 이하 100% · 3,000~5,000만 원 70% · 5,000만 원 초과 30% (종합소득금액의 50% 한도)'
    },
    direct: {
      name: '벤처기업 직접투자', law: '제16조①4호', type: 'bracket',
      hint: '제16조①4호 · 벤처기업등 직접투자: 3,000만 원 이하 100% · 3,000~5,000만 원 70% · 5,000만 원 초과 30% (종합소득금액의 50% 한도)'
    },
    crowd: {
      name: '온라인소액투자중개', law: '제16조①6호', type: 'bracket',
      hint: '제16조①6호 · 온라인소액투자중개(창업 7년 이내 중소기업): 3,000만 원 이하 100% · 3,000~5,000만 원 70% · 5,000만 원 초과 30% (종합소득금액의 50% 한도)'
    },
    vc: {
      name: '벤처투자조합 등 출자', law: '제16조①1·2·5호', type: 'flat10',
      hint: '제16조①1·2·5호 · 벤처투자조합·벤처기업투자신탁·창업벤처전문PEF 출자: 투자금의 10% 일괄 공제 (종합소득금액의 50% 한도, 소득공제 종합한도 2,500만 원 대상)'
    }
  };

  var AMOUNT_MIN = 0;
  var AMOUNT_MAX = 100000;   // 직접 입력 상한: 10억 원(100,000만 원)
  var SLIDER_MAX = 10000;    // 슬라이더 상한: 1억 원(10,000만 원)
  var INCOME_MAX = 1000000;  // 종합소득금액 상한: 100억 원(1,000,000만 원)

  var state = { amount: 3000, method: 'fund', bracket: 'b4', income: 12000 };

  function $(sel) { return document.querySelector(sel); }
  function isNum(v) { return typeof v === 'number' && isFinite(v); }

  function fmtInt(v) {
    if (!isNum(v)) return '0';
    return Math.round(v).toLocaleString('ko-KR');
  }
  function fmtNum1(v) {
    if (!isNum(v)) return '0';
    var r = Math.round(v * 10) / 10;
    return r.toLocaleString('ko-KR', { minimumFractionDigits: r % 1 === 0 ? 0 : 1, maximumFractionDigits: 1 });
  }
  /* 만 원 단위 숫자 → '1,155만 원' */
  function fmtMan(v) {
    if (!isNum(v)) return '-';
    return fmtNum1(v) + '만 원';
  }
  function fmtPct(v, digits) {
    if (!isNum(v)) return '-';
    var d = digits == null ? 1 : digits;
    return v.toFixed(d) + '%';
  }
  function getBracket(id) {
    for (var i = 0; i < BRACKETS.length; i++) if (BRACKETS[i].id === id) return BRACKETS[i];
    return BRACKETS[3];
  }

  // ---------- theme ----------
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    var icon = $('#theme-icon');
    if (icon) icon.textContent = theme === 'dark' ? '☀️' : '🌙';
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0b0e14' : '#f2f5fa');
  }
  function initTheme() {
    var saved = null;
    try { saved = localStorage.getItem(THEME_KEY); } catch (e) {}
    var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    applyTheme(saved === 'dark' || saved === 'light' ? saved : (prefersDark ? 'dark' : 'light'));
    var btn = $('#theme-toggle');
    if (btn) {
      btn.addEventListener('click', function () {
        var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        applyTheme(next);
        try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
      });
    }
  }

  // ---------- calculation ----------
  function compute() {
    var amount = state.amount;                 // 만 원
    var call = METHODS[state.method] || METHODS.fund;
    var bracket = getBracket(state.bracket);
    var eff = bracket.eff;                     // 실효 한계세율(%)

    var parts = [];
    var raw = 0;
    if (call.type === 'bracket') {
      var p1 = Math.min(amount, 3000);
      var p2 = Math.min(Math.max(amount - 3000, 0), 2000);
      var p3 = Math.max(amount - 5000, 0);
      var v1 = p1 * 1.0;
      var v2 = p2 * 0.7;
      var v3 = p3 * 0.3;
      raw = v1 + v2 + v3;
      parts = [
        { label: '3,000만 원 이하 × 100%', value: v1, zero: p1 === 0 },
        { label: '3,000~5,000만 원 × 70%', value: v2, zero: p2 === 0 },
        { label: '5,000만 원 초과 × 30%', value: v3, zero: p3 === 0 }
      ];
    } else {
      raw = amount * 0.10;
      parts = [{ label: '투자금 × 10%', value: raw, zero: amount === 0 }];
    }

    var cap = state.income > 0 ? state.income * 0.5 : null;
    var capApplied = cap !== null && raw > cap;
    var deduction = cap === null ? raw : Math.min(raw, cap);

    var saving = deduction * eff / 100;        // 만 원
    var netCost = amount - saving;
    var defense = amount > 0 ? (saving / amount * 100) : 0;
    var breakeven = amount > 0 ? (netCost / amount * 100) : 100;

    return {
      amount: amount, method: call, bracket: bracket, eff: eff,
      parts: parts, raw: raw, cap: cap, capApplied: capApplied, deduction: deduction,
      saving: saving, netCost: netCost, defense: defense, breakeven: breakeven
    };
  }

  // ---------- render ----------
  function bdRow(label, value, muted, extraClass) {
    return '<div class="bd-row' + (muted ? ' is-muted' : '') + (extraClass ? ' ' + extraClass : '') + '">' +
      '<span>' + label + '</span><b>' + value + '</b></div>';
  }

  function render() {
    var r = compute();

    // 금액 표시
    var big = $('#amount-big');
    if (big) big.textContent = fmtInt(state.amount);
    var range = $('#amount-range');
    if (range) range.value = String(Math.min(Math.max(state.amount, 100), SLIDER_MAX));
    var amountInput = $('#amount-input');
    if (amountInput && document.activeElement !== amountInput) amountInput.value = String(state.amount);
    document.querySelectorAll('#amount-presets .preset').forEach(function (b) {
      b.classList.toggle('is-active', Number(b.getAttribute('data-amount')) === state.amount);
    });

    // 배지
    var bb = $('#bracket-badge');
    if (bb) bb.textContent = '한계세율 ' + fmtPct(r.eff, 1);
    var eb = $('#effective-badge');
    if (eb) eb.textContent = '실효 한계세율 ' + fmtPct(r.eff, 1);

    // 한도
    var capText = $('#cap-text');
    if (capText) capText.textContent = r.cap === null ? '한도 미적용' : fmtMan(r.cap);

    // 메서드 힌트
    var mh = $('#method-hint');
    if (mh) mh.textContent = r.method.hint;

    // 핵심 결과
    $('#saving-big').textContent = fmtMan(r.saving);
    $('#saving-sub').textContent = '소득공제 ' + fmtMan(r.deduction) + ' × ' + fmtPct(r.eff, 1) + ' (지방소득세 포함)';
    $('#deduction').textContent = fmtMan(r.deduction);
    $('#deduction-note').textContent = r.capApplied
      ? ('한도 적용 · 산출 ' + fmtMan(r.raw))
      : (r.cap === null ? '한도 미적용' : ('한도 이내 (' + fmtMan(r.cap) + ')'));
    $('#net-cost').textContent = fmtMan(r.netCost);
    $('#defense-rate').textContent = fmtPct(r.defense, 1);
    $('#breakeven').textContent = fmtPct(r.breakeven, 1);

    // 공제 내역
    var rows = r.parts.map(function (p) {
      return bdRow(p.label, fmtMan(p.value), p.zero);
    }).join('');
    if (r.capApplied) rows += bdRow('산출 공제액', fmtMan(r.raw), false);
    if (r.cap !== null) {
      rows += bdRow('종합소득금액 50% 한도' + (r.capApplied ? ' (적용)' : ''), fmtMan(r.cap), !r.capApplied);
    }
    rows += bdRow('최종 소득공제액', fmtMan(r.deduction), false, 'is-total');
    $('#breakdown').innerHTML = rows;

    var warn = $('#cap-warning');
    if (r.capApplied) {
      warn.hidden = false;
      warn.textContent = '종합소득금액 50% 한도(' + fmtMan(r.cap) + ')에 걸려 ' + fmtMan(r.raw - r.cap) +
        '은 공제되지 않습니다. 이월 공제가 없으므로 공제 시기 변경(투자 후 2년이 되는 날이 속하는 과세연도까지)을 검토하세요.';
    } else {
      warn.hidden = true;
    }

    // 손익분기 비교
    var beW = Math.min(100, Math.max(0, r.breakeven));
    var bar = $('#be-bar');
    if (bar) bar.style.width = beW.toFixed(2) + '%';
    var beVal = $('#be-val');
    if (beVal) beVal.textContent = fmtPct(r.breakeven, 1);
    var track = $('#be-track');
    if (track) track.setAttribute('aria-label', '엔젤 투자 손익분기 회수율 ' + fmtPct(r.breakeven, 1));
    var ex = $('#be-explain');
    if (ex) {
      ex.textContent = '실효 한계세율 ' + fmtPct(r.eff, 1) + ' 구간에서 ' + fmtMan(r.saving) + '을 세금으로 돌려받습니다. ' +
        '일반 투자는 원금 100%를 회수해야 본전이지만, 이 투자는 원금의 ' + fmtPct(r.breakeven, 1) +
        '(' + fmtMan(r.netCost) + ')만 회수해도 본전입니다.';
    }
  }

  // ---------- inputs ----------
  function setAmount(v, fromInput) {
    if (!isNum(v)) v = 0;
    v = Math.round(v);
    if (v < AMOUNT_MIN) v = AMOUNT_MIN;
    if (v > AMOUNT_MAX) v = AMOUNT_MAX;
    state.amount = v;
    var amountInput = $('#amount-input');
    if (amountInput && !fromInput) amountInput.value = String(v);
    render();
  }

  function setIncome(v) {
    if (!isNum(v)) v = 0;
    v = Math.round(v);
    if (v < 0) v = 0;
    if (v > INCOME_MAX) v = INCOME_MAX;
    state.income = v;
    var incomeInput = $('#income-input');
    if (incomeInput && document.activeElement !== incomeInput) incomeInput.value = String(v);
    render();
  }

  function bindInputs() {
    var range = $('#amount-range');
    if (range) {
      range.addEventListener('input', function () {
        setAmount(Number(range.value));
      });
    }

    var amountInput = $('#amount-input');
    if (amountInput) {
      amountInput.addEventListener('input', function () {
        var raw = amountInput.value.replace(/[^0-9]/g, '');
        if (raw !== amountInput.value) amountInput.value = raw;
        setAmount(raw === '' ? 0 : Number(raw), true);
      });
      amountInput.addEventListener('blur', function () {
        amountInput.value = String(state.amount);
      });
    }

    document.querySelectorAll('#amount-presets .preset').forEach(function (b) {
      b.addEventListener('click', function () {
        setAmount(Number(b.getAttribute('data-amount')));
      });
    });

    document.querySelectorAll('input[name="method"]').forEach(function (radio) {
      radio.addEventListener('change', function () {
        if (radio.checked) {
          state.method = radio.value;
          render();
        }
      });
    });

    var bracketBtns = document.querySelectorAll('#bracket-group .bracket');
    function selectBracket(id) {
      state.bracket = id;
      bracketBtns.forEach(function (b) {
        var on = b.getAttribute('data-bracket') === id;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-checked', on ? 'true' : 'false');
      });
      render();
    }
    bracketBtns.forEach(function (b, idx) {
      b.addEventListener('click', function () { selectBracket(b.getAttribute('data-bracket')); });
      b.addEventListener('keydown', function (ev) {
        if (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft' && ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp') return;
        ev.preventDefault();
        var next = (ev.key === 'ArrowRight' || ev.key === 'ArrowDown') ? (idx + 1) % bracketBtns.length : (idx - 1 + bracketBtns.length) % bracketBtns.length;
        bracketBtns[next].focus();
        selectBracket(bracketBtns[next].getAttribute('data-bracket'));
      });
    });

    var incomeInput = $('#income-input');
    if (incomeInput) {
      incomeInput.addEventListener('input', function () {
        var raw = incomeInput.value.replace(/[^0-9]/g, '');
        if (raw !== incomeInput.value) incomeInput.value = raw;
        setIncome(raw === '' ? 0 : Number(raw));
      });
      incomeInput.addEventListener('blur', function () {
        incomeInput.value = String(state.income);
      });
    }
  }

  function init() {
    initTheme();
    bindInputs();

    // 초기 상태 UI 동기화 (라디오·구간 버튼)
    var checkedMethod = document.querySelector('input[name="method"]:checked');
    if (checkedMethod) state.method = checkedMethod.value;
    var activeBracket = document.querySelector('#bracket-group .bracket.is-active, #bracket-group .bracket[aria-checked="true"]');
    if (activeBracket) {
      state.bracket = activeBracket.getAttribute('data-bracket');
      document.querySelectorAll('#bracket-group .bracket').forEach(function (b) {
        var on = b === activeBracket;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-checked', on ? 'true' : 'false');
      });
    }
    var incomeInput = $('#income-input');
    if (incomeInput) state.income = Number(incomeInput.value) || 0;

    render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
