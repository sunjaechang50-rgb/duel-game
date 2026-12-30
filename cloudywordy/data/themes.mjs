// 테마 데이, 이벤트, 스킨 가격. 고친 뒤 node tools/words.mjs를 돌리면 웹과 로블록스용 파일이 함께 바뀐다.
const w = (s) => s.trim().split(/\s+/);
// 일요일부터 토요일까지
export const THEMES = [
  { name: '옷과 몸', en: 'Clothes & Body', words: w('shirt skirt dress jeans glove scarf socks boots shoes jacket coat belt hood sleeve button pocket collar zipper sandal sweater blouse apron crown robe silk denim linen cotton wool face nose mouth cheek chin neck elbow wrist hand finger thumb chest heart brain skin bone knee ankle foot tooth tongue muscle hair beard vest') },
  { name: '동물', en: 'Animals', words: w('tiger lion bear wolf zebra horse sheep goat goose duck eagle hawk raven robin parrot turkey swan crow snake lizard turtle frog toad whale shark otter seal squid octopus shrimp crab lobster salmon trout tuna mouse rabbit badger beaver monkey koala panda camel llama donkey hyena moose deer bison spider beetle moth snail kitten puppy falcon pigeon jaguar') },
  { name: '집과 물건', en: 'Home & Things', words: w('chair table couch sofa shelf drawer closet mirror pillow carpet window door floor wall roof attic garage kitchen oven stove sink fridge spoon fork knife plate bowl kettle bottle basket bucket broom towel soap brush lamp candle clock phone radio camera laptop pencil eraser paper ruler folder hammer nail wrench ladder shovel garden fence blanket vase') },
  { name: '음식과 음료', en: 'Food & Drink', words: w('apple grape lemon mango melon peach berry cherry banana orange papaya bread toast bagel donut cookie waffle pasta pizza salad soup steak bacon sushi taco curry rice bean corn onion garlic carrot potato tomato celery cheese butter cream yogurt honey sugar salt pepper sauce juice water milk coffee cocoa soda candy cake muffin olive walnut peanut') },
  { name: '자연과 날씨', en: 'Nature & Weather', words: w('cloud storm rain snow wind sunny foggy frost breeze thunder river ocean lake pond stream beach coast island forest jungle desert valley canyon cliff mountain hill cave volcano flower petal rose tulip daisy lily grass leaf tree branch root seed moss fern bush cactus stone rock sand mud earth moon star planet comet sunset winter spring summer autumn') },
  { name: '여행과 장소', en: 'Travel & Places', words: w('hotel motel hostel train plane ferry cruise subway taxi truck canoe ticket luggage guide map route road street bridge tunnel harbor port airport station museum palace castle temple church tower market mall shop store cafe bakery bank school library park plaza beach resort camp tent hike trail tour trip travel voyage city town village border desert island farm stadium') },
  { name: '스포츠와 놀이', en: 'Sports & Play', words: w('soccer tennis hockey boxing karate skiing golf rugby judo swim dive jump race sprint relay throw catch kick score goal match team coach player referee medal trophy winner final field court track arena pool racket glove helmet whistle ball dart chess card dice puzzle game joker bowling skate surf sled climb cycle toss serve block squad league champ') },
];
// 주마다 하나씩 돌아가고, 한 묶음은 5문제씩 두 번 쓴다.
export const WEEKLY = [
  { name: '음악 주간', en: 'Music', words: w('piano guitar violin drum flute melody rhythm chorus singer tempo') },
  { name: '우주 탐험', en: 'Space', words: w('rocket orbit comet planet galaxy cosmos lunar meteor alien solar') },
  { name: '게임 주간', en: 'Games', words: w('level boss quest arcade player bonus sword shield magic pixel') },
  { name: '바다 여행', en: 'Sea', words: w('ocean anchor sailor coral wave pearl pirate ship reef whale') },
  { name: '영화 주간', en: 'Movies', words: w('movie actor scene script screen drama comedy camera hero studio') },
  { name: '직업 체험', en: 'Jobs', words: w('doctor nurse pilot chef farmer artist baker lawyer police driver') },
  { name: '색깔 주간', en: 'Colors', words: w('purple orange yellow green brown white black pink silver violet') },
  { name: '탐정 주간', en: 'Mystery', words: w('clue secret detect thief puzzle shadow riddle crime alibi motive') },
];
// 1월부터 12월까지
export const MONTHLY = [
  { name: '새해 이벤트', en: 'New Year', words: w('year start fresh goal wish plan party snow family future') },
  { name: '초콜릿과 마음', en: 'Love & Chocolate', words: w('heart love candy cocoa sweet rose letter friend gift flower') },
  { name: '새 학기 이벤트', en: 'Back to School', words: w('school class study pencil lesson book desk friend campus locker') },
  { name: '봄꽃 이벤트', en: 'Spring', words: w('spring bloom petal garden breeze picnic tulip sunny flower seed') },
  { name: '가족의 달', en: 'Family', words: w('mother father sister family parent uncle aunt cousin baby home') },
  { name: '스포츠 대회', en: 'Sports Cup', words: w('soccer goal medal trophy team final winner coach match cheer') },
  { name: '여름 휴가', en: 'Vacation', words: w('summer travel beach hotel camp plane swim tent resort island') },
  { name: '한여름 바다', en: 'Midsummer', words: w('wave sand shell surf sunset ocean melon coast boat splash') },
  { name: '한가위 이벤트', en: 'Harvest', words: w('moon full field family rice fruit autumn feast grain basket') },
  { name: '할로윈', en: 'Halloween', words: w('ghost witch candy mask spooky zombie night spider scary castle') },
  { name: '시험 응원', en: 'Exam', words: w('exam study test grade answer pencil focus score pass effort') },
  { name: '겨울 축제', en: 'Holiday', words: w('winter jolly sleigh carol candle bell gift snow star cookie') },
];
// season은 살 수 있는 달. 없으면 언제나.
export const SKINS = [
  { id: 'cloud', name: '맑은 구름', price: 0 },
  { id: 'mono', name: '미니멀 모노크롬', price: 0 },
  { id: 'cozy', name: '다크 코지', price: 100 },
  { id: 'paper', name: '페이퍼 & 잉크', price: 100 },
  { id: 'cafe', name: '코지 카페', price: 150 },
  { id: 'arcade', name: '레트로 아케이드', price: 200 },
  { id: 'spring', name: '봄 파스텔', price: 200, season: [3, 4, 5] },
  { id: 'summer', name: '여름 시트러스', price: 200, season: [6, 7, 8] },
  { id: 'autumn', name: '가을 단풍', price: 200, season: [9, 10, 11] },
  { id: 'winter', name: '겨울 눈밭', price: 200, season: [12, 1, 2] },
];
