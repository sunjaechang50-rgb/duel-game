--!strict
-- 위스프, 연속 기록, 스킨. src/progress.js와 결과가 똑같다. 서버에서만 부르고 표를 그대로 DataStore에 저장한다.
local SKINS = (require :: any)("./CloudyThemes").SKINS -- 스튜디오에서는 require(script.Parent.CloudyThemes)
local P = {}
P.COIN = { daily = 20, streak = 5, streakMax = 30, week = 50, event = 10, rush = 2, rushCap = 20, duel = 10, duelLoss = 3, duelCap = 30 }
P.ATTEND = { 5, 5, 10, 10, 15, 15, 30 }
local COIN = P.COIN
function P.newProgress()
	return {
		coins = 0, streak = 0, best = 0, lastDay = -9, attendDay = -9, attendRun = 0, doneDay = -9, doneWon = false,
		events = {} :: { [string]: number }, capDay = -9, rushToday = 0, duelToday = 0, rushBest = 0,
		skins = { cloud = true, mono = true } :: { [string]: boolean }, skin = "cloud",
	}
end
type Progress = typeof(P.newProgress())
local function extra(n: number, hard: boolean): number
	return if hard then n * 3 // 2 else n
end
function P.streakNow(p: Progress, day: number): number
	return if p.lastDay >= day - 1 then p.streak else 0
end
function P.attendNext(p: Progress, day: number): number
	return if p.attendDay >= day then p.attendRun elseif p.attendDay == day - 1 then p.attendRun + 1 else 1
end
function P.attend(p: Progress, day: number): number
	if p.attendDay >= day then
		return 0
	end
	p.attendRun = P.attendNext(p, day)
	p.attendDay = day
	local got = P.ATTEND[(p.attendRun - 1) % #P.ATTEND + 1]
	p.coins += got
	return got
end
function P.finishDaily(p: Progress, day: number, won: boolean, hard: boolean): number
	if p.doneDay >= day then
		return 0
	end
	p.doneDay, p.doneWon = day, won
	if not won then
		p.streak = 0
		return 0
	end
	p.streak = P.streakNow(p, day) + 1
	p.lastDay = day
	p.best = math.max(p.best, p.streak)
	local got = extra(COIN.daily, hard) + math.min((p.streak - 1) * COIN.streak, COIN.streakMax)
	if p.streak % 7 == 0 then
		got += COIN.week
	end
	p.coins += got
	return got
end
function P.eventAt(p: Progress, id: string): number
	return p.events[id] or 0
end
-- 하나라도 포기한 묶음(gaveUp)은 보너스가 없다. events에 "이름-quit"으로 적어 둔다.
function P.finishEvent(p: Progress, id: string, size: number, bonus: number, won: boolean, hard: boolean, gaveUp: boolean): number
	local n = P.eventAt(p, id)
	if n >= size then
		return 0
	end
	p.events[id] = n + 1
	if gaveUp then
		p.events[id .. "-quit"] = 1
	end
	local got = if won then extra(COIN.event, hard) else 0
	if n + 1 == size and P.eventAt(p, id .. "-quit") == 0 then
		got += bonus
	end
	p.coins += got
	return got
end
local function newDay(p: Progress, day: number)
	if p.capDay ~= day then
		p.capDay, p.rushToday, p.duelToday = day, 0, 0
	end
end
function P.finishRush(p: Progress, day: number, score: number): number
	newDay(p, day)
	p.rushBest = math.max(p.rushBest, score)
	local got = math.min(score * COIN.rush, COIN.rushCap - p.rushToday)
	p.rushToday += got
	p.coins += got
	return got
end
-- 이기면 10, 지거나 비기면 3. 포기한 사람(gaveUp)과 한 번도 추측하지 않은 사람은 이겨도 못 받는다. 하루 한도는 합쳐서 센다.
function P.finishDuel(p: Progress, day: number, won: boolean, tries: number, gaveUp: boolean): number
	newDay(p, day)
	local got = math.min(if gaveUp or tries == 0 then 0 elseif won then COIN.duel else COIN.duelLoss, COIN.duelCap - p.duelToday)
	p.duelToday += got
	p.coins += got
	return got
end
function P.onSale(id: string, month: number): boolean
	for _, s in SKINS do
		if s.id == id then
			return #s.season == 0 or table.find(s.season, month) ~= nil
		end
	end
	return false
end
function P.buy(p: Progress, id: string, month: number): string
	local skin
	for _, s in SKINS do
		if s.id == id then
			skin = s
		end
	end
	if not skin then
		return "none"
	elseif p.skins[id] then
		return "own"
	elseif not P.onSale(id, month) then
		return "season"
	elseif p.coins < skin.price then
		return "coins"
	end
	p.coins -= skin.price
	p.skins[id] = true
	return ""
end
function P.wear(p: Progress, id: string): string
	if not p.skins[id] then
		return "none"
	end
	p.skin = id
	return ""
end
return P
