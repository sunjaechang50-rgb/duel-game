--!strict
-- 오늘의 테마와 이벤트 문제. src/daily.js와 결과가 똑같다.
-- day는 1970-01-01부터 센 날짜 수: 한국 시각이면 (os.time() + 9 * 3600) // 86400
local T = (require :: any)("./CloudyThemes") -- 스튜디오에서는 require(script.Parent.CloudyThemes)
local D = {}
function D.weekday(day: number): number
	return (day + 4) % 7 -- 0 일요일
end
local function week(day: number): number
	return (day + 3) // 7
end
function D.daily(day: number)
	local t = T.THEMES[D.weekday(day) + 1]
	return { name = t.name, en = t.en, word = t.words[week(day) % #t.words + 1] }
end
function D.weekly(day: number)
	local n = week(day)
	local g, from = T.WEEKLY[n % #T.WEEKLY + 1], if (n // #T.WEEKLY) % 2 == 0 then 1 else 6
	return { id = `w{n}`, name = g.name, en = g.en, words = table.move(g.words, from, from + 4, 1, {}), bonus = 30 }
end
function D.monthly(year: number, month: number)
	local g = T.MONTHLY[month]
	return { id = `m{year * 12 + month}`, name = g.name, en = g.en, words = table.clone(g.words), bonus = 60 }
end
return D
