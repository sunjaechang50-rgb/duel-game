--!strict
-- Cloudywordy 규칙. 화면, 통신, 시계를 모른다(시각과 난수는 밖에서 받는다).
-- src/rules.js와 함수 이름, 순서, 결과가 똑같다. 플레이어 번호만 1, 2다(웹은 0, 1). 무승부는 0이다(웹은 -1).
-- 서버(ServerScriptService)에서만 부르고, 각자에게는 view 결과만 보낸다.
local Words = (require :: any)("./CloudyWords") -- 스튜디오에서는 require(script.Parent.CloudyWords)

local R = {}
R.TRIES, R.THEME_TRIES, R.PICK_TIME, R.READY_TIME = 6, 5, 60, 5
R.PLAY_TIME, R.RUSH_TIME, R.NO_LIMIT = 300, 180, 1e9
R.MODES = {
	basic = { name = "기본", len = 5 },
	short = { name = "짧게", len = 4 },
	long = { name = "길게", len = 6 },
} :: { [string]: { name: string, len: number } }
R.MISS, R.NEAR, R.HIT = 0, 1, 2

type Row = { word: string, marks: { number } }
type Player = { secret: string, rows: { Row }, solved: boolean, again: boolean }
export type Match = { mode: string, hard: boolean, tries: number, time: number, rush: boolean, score: number, last: string, solo: boolean, phase: string, until_: number, players: { Player }, winner: number, reason: string }
type Rand = (number) -> number

local function split(text: string, len: number, into: { [string]: boolean })
	for i = 1, #text, len do
		into[string.sub(text, i, i + len - 1)] = true
	end
	return into
end
-- 정답 풀(pickable): 문제로 나오고 친구에게 낼 수 있는 단어. 입력 풀(guessable): 추측할 때 쓸 수 있는 모든 단어
local pickable, guessable = {}, {}
for _, n in { 4, 5, 6 } do
	pickable[n] = split(Words[n].A, n, {})
	guessable[n] = split(Words[n].C, n, split(Words[n].B, n, split(Words[n].A, n, {})))
end
function R.canPick(word: string, len: number): boolean
	return pickable[len][word] == true
end
function R.canGuess(word: string, len: number): boolean
	return guessable[len][word] == true
end
-- rand(n)은 0 이상 n 미만의 정수
function R.randomWord(len: number, rand: Rand): string
	local a = Words[len].A
	local i = rand(#a / len) * len
	return string.sub(a, i + 1, i + len)
end

-- 정답 풀에서 찾기. text로 시작하는 단어가 먼저, 중간에 들어 있는 단어가 다음. 앞에서 n개와 전체 개수
function R.search(len: number, text: string, n: number): { words: { string }, total: number }
	local a = Words[len].A
	local first: { string }, later: { string } = {}, {}
	for i = 1, #a, len do
		local word = string.sub(a, i, i + len - 1)
		local at = string.find(word, text, 1, true)
		if at == 1 then
			table.insert(first, word)
		elseif at then
			table.insert(later, word)
		end
	end
	local words: { string } = {}
	for _, list in { first, later } do
		for _, x in list do
			if #words < n then
				table.insert(words, x)
			end
		end
	end
	return { words = words, total = #first + #later }
end

-- 친구에게 낼 단어 추천. 서로 다른 단어 n개
function R.suggest(len: number, n: number, rand: Rand): { string }
	local out: { string } = {}
	while #out < n do
		local word = R.randomWord(len, rand)
		if not table.find(out, word) then
			table.insert(out, word)
		end
	end
	return out
end

function R.mark(guess: string, secret: string): { number }
	local marks, left = {}, {}
	for i = 1, #secret do
		marks[i] = R.MISS
		local s = string.sub(secret, i, i)
		if string.sub(guess, i, i) == s then
			marks[i] = R.HIT
		else
			left[s] = (left[s] or 0) + 1
		end
	end
	for i = 1, #secret do
		local g = string.sub(guess, i, i)
		if marks[i] == R.MISS and (left[g] or 0) > 0 then
			marks[i] = R.NEAR
			left[g] -= 1
		end
	end
	return marks
end

local function player(): Player
	return { secret = "", rows = {}, solved = false, again = false }
end
local function begin(m: Match, now: number): Match
	m.phase = "play"
	m.until_ = now + m.time
	return m
end
function R.newMatch(mode: string, now: number, hard: boolean): Match
	return { mode = mode, hard = hard, tries = R.TRIES, time = R.PLAY_TIME, rush = false, score = 0, last = "", solo = false, phase = "pick", until_ = now + R.PICK_TIME, players = { player(), player() }, winner = 0, reason = "" }
end
function R.newSolo(mode: string, now: number, hard: boolean, rand: Rand): Match
	local m = R.newMatch(mode, now, hard)
	m.solo = true
	m.players[1].secret = R.randomWord(R.MODES[mode].len, rand)
	return begin(m, now)
end
function R.newRush(mode: string, now: number, hard: boolean, rand: Rand): Match
	local m = R.newSolo(mode, now, hard, rand)
	m.rush = true
	m.time = R.RUSH_TIME
	return begin(m, now)
end
function R.newTheme(word: string, now: number, hard: boolean): Match
	local mode = "basic"
	if #word == R.MODES.short.len then
		mode = "short"
	elseif #word == R.MODES.long.len then
		mode = "long"
	end
	local m = R.newMatch(mode, now, hard)
	m.solo, m.tries, m.time = true, R.THEME_TRIES, R.NO_LIMIT
	m.players[1].secret = word
	return begin(m, now)
end

-- 하드 모드. 어긴 규칙을 "종류 자리 글자"로 돌려준다(자리는 1부터). 지켰으면 "".
function R.hardCheck(rows: { Row }, word: string): string
	local function at(s: string, i: number)
		return string.sub(s, i, i)
	end
	local function count(text: string, c: string)
		local n = 0
		for i = 1, #text do
			if at(text, i) == c then
				n += 1
			end
		end
		return n
	end
	for _, r in rows do
		for i = 1, #word do
			if r.marks[i] == R.HIT and at(word, i) ~= at(r.word, i) then
				return `hit {i} {at(r.word, i)}`
			end
		end
	end
	for _, r in rows do
		for i = 1, #word do
			local c, need = at(r.word, i), 0
			for k = 1, #word do
				if at(r.word, k) == c and r.marks[k] ~= R.MISS then
					need += 1
				end
			end
			if count(word, c) < need then
				return `near {i} {c}`
			end
			if r.marks[i] == R.MISS and count(word, c) > need then
				return `miss {i} {c}`
			end
		end
	end
	return ""
end

local function finish(m: Match, winner: number, reason: string)
	m.phase, m.winner, m.reason = "end", winner, reason
end
local function judge(m: Match)
	local a, b = m.players[1], m.players[2]
	if m.solo then
		if a.solved then
			finish(m, 1, "solved")
		elseif #a.rows >= m.tries then
			finish(m, 0, "tries")
		end
		return
	end
	if a.solved and b.solved then
		finish(m, if #a.rows < #b.rows then 1 else 2, "fewer")
		return
	end
	for i = 1, 2 do
		local me, other = m.players[i], m.players[3 - i]
		if me.solved and #other.rows >= #me.rows - 1 then
			finish(m, i, if #other.rows >= m.tries then "only" else "fewer")
			return
		end
	end
	if #a.rows >= m.tries and #b.rows >= m.tries then
		finish(m, 0, "tries")
	end
end

function R.pick(m: Match, who: number, word: string, now: number): string
	local other = m.players[3 - who]
	if m.phase ~= "pick" or other.secret ~= "" then
		return "late"
	end
	if not R.canPick(word, R.MODES[m.mode].len) then
		return "word"
	end
	other.secret = word
	-- 둘 다 정했으면 READY_TIME 뒤에 시작한다. 시작은 tick이 한다.
	if m.players[who].secret ~= "" then
		m.until_ = math.min(m.until_, now + R.READY_TIME)
	end
	return ""
end
function R.guess(m: Match, who: number, word: string, rand: Rand): string
	local p = m.players[who]
	if m.phase ~= "play" or p.solved or #p.rows >= m.tries then
		return "late"
	end
	if not R.canGuess(word, R.MODES[m.mode].len) then
		return "word"
	end
	for _, r in p.rows do
		if r.word == word then
			return "same"
		end
	end
	if m.hard then
		local why = R.hardCheck(p.rows, word)
		if why ~= "" then
			return why
		end
	end
	table.insert(p.rows, { word = word, marks = R.mark(word, p.secret) })
	p.solved = word == p.secret
	if m.rush then
		if p.solved or #p.rows >= m.tries then
			if p.solved then
				m.score += 1
			end
			m.last = p.secret
			p.rows, p.solved = {}, false
			p.secret = R.randomWord(R.MODES[m.mode].len, rand)
		end
		return ""
	end
	judge(m)
	return ""
end
function R.limit(m: Match, who: number): number
	local other = m.players[3 - who]
	return if not m.solo and other.solved then #other.rows - 1 else m.tries
end
-- 포기하기. 대결은 상대가 이긴다. 이미 맞혔으면 포기할 수 없다.
function R.giveUp(m: Match, who: number): string
	if m.phase ~= "play" or m.players[who].solved then
		return "late"
	end
	local winner = 0
	if not m.solo then
		winner = 3 - who
	elseif m.rush and m.score > 0 then
		winner = 1 -- 타임 어택은 지금까지 맞힌 만큼 인정한다
	end
	finish(m, winner, "giveup")
	return ""
end
function R.tick(m: Match, now: number, rand: Rand): boolean
	if now < m.until_ then
		return false
	end
	if m.phase == "pick" then
		for _, p in m.players do
			if p.secret == "" then
				p.secret = R.randomWord(R.MODES[m.mode].len, rand)
			end
		end
		begin(m, now)
		return true
	end
	if m.phase == "play" then
		if m.rush then
			finish(m, if m.score > 0 then 1 else 0, "time")
			return true
		end
		local a, b = m.players[1], m.players[2]
		finish(m, if a.solved then 1 elseif b.solved then 2 else 0, if a.solved or b.solved then "only" else "time")
		return true
	end
	return false
end
function R.again(m: Match, who: number): boolean
	if m.phase ~= "end" then
		return false
	end
	m.players[who].again = true
	return m.players[1].again and m.players[2].again
end

function R.view(m: Match, who: number, now: number)
	local me, other, ended = m.players[who], m.players[3 - who], m.phase == "end"
	local otherRows = {}
	for i, r in other.rows do
		otherRows[i] = { word = if ended then r.word else "", marks = r.marks }
	end
	return {
		mode = m.mode, hard = m.hard, tries = m.tries, rush = m.rush, score = m.score, last = m.last, solo = m.solo, phase = m.phase, left = math.max(0, m.until_ - now), limit = R.limit(m, who),
		picked = other.secret ~= "", otherPicked = me.secret ~= "", solved = me.solved, otherSolved = other.solved,
		rows = table.clone(me.rows), otherRows = otherRows,
		result = if not ended then "" elseif m.winner == 0 then "draw" elseif m.winner == who then "win" else "lose",
		reason = m.reason, again = me.again, otherAgain = other.again,
		answer = if ended then me.secret else "", otherAnswer = if ended then other.secret else "",
	}
end

return R
