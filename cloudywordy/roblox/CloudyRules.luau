--!strict
-- Cloudywordy 규칙. 화면, 통신, 시계를 모른다(시각과 난수는 밖에서 받는다).
-- src/rules.js와 함수 이름, 순서, 결과가 똑같다. 플레이어 번호만 1, 2다(웹은 0, 1). 무승부는 0이다(웹은 -1).
-- 서버(ServerScriptService)에서만 부르고, 각자에게는 view 결과만 보낸다.
local Words = (require :: any)("./CloudyWords") -- 스튜디오에서는 require(script.Parent.CloudyWords)

local R = {}
R.TRIES, R.PICK_TIME, R.READY_TIME, R.PLAY_TIME = 6, 60, 5, 300
R.MODES = {
	basic = { name = "기본", len = 5 },
	short = { name = "짧게", len = 4 },
	long = { name = "길게", len = 6 },
} :: { [string]: { name: string, len: number } }
R.MISS, R.NEAR, R.HIT = 0, 1, 2

type Row = { word: string, marks: { number } }
type Player = { secret: string, rows: { Row }, solved: boolean, again: boolean }
export type Match = { mode: string, solo: boolean, phase: string, until_: number, players: { Player }, winner: number, reason: string }
type Rand = (number) -> number

local function split(text: string, len: number, into: { [string]: boolean })
	for i = 1, #text, len do
		into[string.sub(text, i, i + len - 1)] = true
	end
	return into
end
local pickable, guessable = {}, {}
for _, n in { 4, 5, 6 } do
	pickable[n] = split(Words[n].B, n, split(Words[n].A, n, {}))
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
	m.until_ = now + R.PLAY_TIME
	return m
end
function R.newMatch(mode: string, now: number): Match
	return { mode = mode, solo = false, phase = "pick", until_ = now + R.PICK_TIME, players = { player(), player() }, winner = 0, reason = "" }
end
function R.newSolo(mode: string, now: number, rand: Rand): Match
	local m = R.newMatch(mode, now)
	m.solo = true
	m.players[1].secret = R.randomWord(R.MODES[mode].len, rand)
	return begin(m, now)
end

local function finish(m: Match, winner: number, reason: string)
	m.phase, m.winner, m.reason = "end", winner, reason
end
local function judge(m: Match)
	local a, b = m.players[1], m.players[2]
	if m.solo then
		if a.solved then
			finish(m, 1, "solved")
		elseif #a.rows >= R.TRIES then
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
			finish(m, i, if #other.rows >= R.TRIES then "only" else "fewer")
			return
		end
	end
	if #a.rows >= R.TRIES and #b.rows >= R.TRIES then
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
function R.guess(m: Match, who: number, word: string): string
	local p = m.players[who]
	if m.phase ~= "play" or p.solved or #p.rows >= R.TRIES then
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
	table.insert(p.rows, { word = word, marks = R.mark(word, p.secret) })
	p.solved = word == p.secret
	judge(m)
	return ""
end
function R.limit(m: Match, who: number): number
	local other = m.players[3 - who]
	return if not m.solo and other.solved then #other.rows - 1 else R.TRIES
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
		mode = m.mode, solo = m.solo, phase = m.phase, left = math.max(0, m.until_ - now), limit = R.limit(m, who),
		picked = other.secret ~= "", otherPicked = me.secret ~= "", solved = me.solved, otherSolved = other.solved,
		rows = table.clone(me.rows), otherRows = otherRows,
		result = if not ended then "" elseif m.winner == 0 then "draw" elseif m.winner == who then "win" else "lose",
		reason = m.reason, again = me.again, otherAgain = other.again,
		answer = if ended then me.secret else "", otherAnswer = if ended then other.secret else "",
	}
end

return R
