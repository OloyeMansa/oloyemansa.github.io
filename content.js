/* Words, example sentences and the level test.
   One line per word:  word | meaning | example sentence | picture (optional)
   Every example sentence is also used in "Build the sentence" and "Listen and write". */
/* other correct orders of an example sentence, for "Build the sentence" */
const ALT = {
  'We have rice and fish today.': ['We have fish and rice today.'],
  'My bedroom is small and warm.': ['My bedroom is warm and small.'],
  'They go to school by bus.': ['They go by bus to school.'],
  'Put on your coat, please.': ['Put your coat on, please.', 'Please put on your coat.', 'Please put your coat on.'],
  'Please close the door.': ['Close the door please.'],
  'My new shoes are blue.': ['My blue shoes are new.'],
  'The climate is changing quickly.': ['The climate is quickly changing.'],
  'Air pollution is a serious problem here.': ['Air pollution here is a serious problem.'],
  'He gave up smoking last year.': ['He gave smoking up last year.'],
  'I found out the truth by accident.': ['I found the truth out by accident.'],
  'They put off the meeting until Monday.': ['They put the meeting off until Monday.'],
  'She turned down the job offer.': ['She turned the job offer down.'],
  'She pointed out a mistake in my essay.': ['She pointed a mistake out in my essay.'],
  'He is ambitious and works hard.': ['He works hard and is ambitious.'],
  'I often have lunch with a colleague.': ['I have lunch with a colleague often.'],
  'I commute to the city by train.': ['I commute by train to the city.'],
  'We rely on our phones too much.': ['We rely too much on our phones.'],
  'We only eat out once in a blue moon.': ['We eat out only once in a blue moon.'],
  'The party soon got out of hand.': ['The party got out of hand soon.'],
  'The champion was charming and self-effacing.': ['The champion was self-effacing and charming.']
};
const W = {
A1: {
  family: ['My family', `
mother|your parent, a woman|My mother is a doctor.|👩
father|your parent, a man|His father works in a bank.|👨
sister|a girl with the same parents as you|My sister is ten years old.|👧
brother|a boy with the same parents as you|Her brother likes football.|👦
grandmother|the mother of your mum or dad|My grandmother makes good soup.|👵
grandfather|the father of your mum or dad|My grandfather has a big garden.|👴
baby|a very young child|The baby is asleep.|👶
husband|the man a woman is married to|Her husband is very tall.|🤵
wife|the woman a man is married to|His wife is a teacher.|👰
friend|a person you like and know well|Sam is my best friend.|🧑‍🤝‍🧑`],
  food: ['Food and drink', `
bread|food made from flour, good for sandwiches|I eat bread for breakfast.|🍞
cheese|yellow or white food made from milk|She likes cheese on her pizza.|🧀
egg|it comes from a chicken|I would like an egg, please.|🥚
apple|a round red or green fruit|There is an apple in my bag.|🍎
rice|small white food, popular in Asia|We have rice and fish today.|🍚
fish|an animal that lives in water; you can eat it|My cat loves fish.|🐟
water|a clear drink with no colour|Can I have some water?|💧
milk|a white drink from a cow|There is milk in the fridge.|🥛
tea|a hot drink made with leaves|My mum drinks tea every morning.|🍵
soup|hot food you eat with a spoon|This soup is very hot.|🍲`],
  day: ['My day', `
get up|leave your bed in the morning|I get up at seven o'clock.|⏰
have breakfast|eat in the morning|We have breakfast in the kitchen.|🥣
go to school|travel to your lessons|They go to school by bus.|🏫
do homework|do work from school at home|I do my homework after dinner.|📝
cook dinner|make the evening meal|My father cooks dinner on Sunday.|🍳
watch TV|look at a film or a show at home|She watches TV in the evening.|📺
have a shower|wash your body under water|He has a shower every morning.|🚿
go to bed|end your day and sleep|The children go to bed at nine.|🛏️
read a book|look at words and enjoy a story|I read a book before bed.|📖
play football|do a sport with a ball and two teams|We play football on Saturday.|⚽`],
  house: ['My house', `
kitchen|the room where you cook|There is a table in the kitchen.|🍽️
bedroom|the room where you sleep|My bedroom is small and warm.|🛌
bathroom|the room where you wash|The bathroom is next to my room.|🛁
chair|a seat for one person|There are four chairs here.|🪑
door|you open it to go into a room|Please close the door.|🚪
window|glass in the wall; you look out of it|The cat is sitting at the window.|🪟
bed|you sleep in it|Your phone is on the bed.|🛏️
sofa|a long soft seat for two or three people|We sit on the sofa together.|🛋️
lamp|it gives you light|There is a lamp on my desk.|💡
garden|a place outside with grass and flowers|There are flowers in the garden.|🌷`],
  clothes: ['Clothes', `
shirt|you wear it on the top half of your body|He is wearing a white shirt.|👔
shoes|you wear them on your feet outside|My new shoes are blue.|👟
hat|you wear it on your head|That is a very big hat!|👒
dress|a girl or woman wears it; one piece|She has a beautiful red dress.|👗
coat|you wear it outside when it is cold|Put on your coat, please.|🧥
socks|you wear them inside your shoes|I can't find my socks.|🧦
trousers|they cover both your legs|These trousers are too long.|👖
glasses|they help you see better|My teacher wears glasses.|👓
gloves|they keep your hands warm|You need gloves in winter.|🧤
bag|you carry your things in it|My books are in my bag.|👜`],
  animals: ['Animals', `
dog|a pet that says "woof"|Our dog likes long walks.|🐕
cat|a small pet that says "miaow"|The cat is under the bed.|🐈
bird|it has wings and can fly|A bird is singing in the tree.|🐦
horse|a big animal that people can ride|She can ride a horse.|🐎
cow|a farm animal that gives milk|The cow is eating grass.|🐄
lion|a big wild cat, "the king"|A lion can run very fast.|🦁
elephant|a very big grey animal with a long nose|The elephant is drinking water.|🐘
monkey|a funny animal that climbs trees|That monkey has a banana.|🐒
rabbit|a small animal with long ears|My rabbit eats carrots.|🐇
snake|a long animal with no legs|I am afraid of snakes.|🐍`]
},
A2: {
  town: ['Around town', `
library|a place where you can borrow books|You must be quiet in the library.|📚
chemist's|a shop that sells medicine|Is there a chemist's near here?|💊
bridge|you use it to cross a river|Go over the bridge and turn left.|🌉
traffic lights|red, yellow and green lights on a road|Stop at the traffic lights.|🚦
corner|the place where two streets meet|The bank is on the corner.|
crowded|full of people|The market was very crowded yesterday.|
square|an open area in the middle of a town|We met in the main square.|
pavement|the part of the street where people walk|Don't ride your bike on the pavement.|
opposite|on the other side, facing something|My house is opposite the park.|
queue|a line of people who are waiting|There was a long queue outside the cinema.|`],
  travel: ['Travel', `
ticket|a small paper that lets you travel or go in|I bought my ticket online.|🎫
luggage|the bags you take on a trip|Our luggage is very heavy.|🧳
passport|a document you need to visit another country|Don't forget your passport!|🛂
platform|where you stand to get on a train|The train leaves from platform four.|🚉
journey|when you travel from one place to another|The journey took six hours.|
delayed|late, not on time|Our flight was delayed by snow.|
abroad|in or to another country|Have you ever been abroad?|
arrive|get to a place|What time does the bus arrive?|
miss|be too late to catch a bus or train|Hurry up or we'll miss the train!|
single room|a hotel room for one person|I'd like to book a single room.|`],
  feelings: ['Feelings', `
worried|thinking that something bad may happen|I'm worried about my exam.|😟
excited|very happy about something that will happen|The kids are excited about the trip.|🤩
bored|not interested, with nothing to do|He was bored during the film.|🥱
angry|feeling that you want to shout|Why are you angry with me?|😠
surprised|feeling that you did not expect something|She was surprised to see us.|😲
tired|needing to rest or sleep|I was too tired to cook.|😴
proud|pleased about something you or others did|My parents are proud of me.|
lonely|sad because you are alone|He felt lonely in the new city.|
embarrassed|feeling that people are looking at your mistake|I was embarrassed when I fell over.|😳
relaxed|calm and not worried|I always feel relaxed at the beach.|😌`],
  health: ['Health and body', `
headache|a pain in your head|I've got a terrible headache.|🤕
cough|a noise from your throat when you are ill|You should see a doctor about that cough.|
temperature|you have one when your body is too hot|She stayed at home with a temperature.|🌡️
medicine|you take it to get better|Take this medicine twice a day.|💊
hurt|cause pain, or feel pain|My feet hurt after the walk.|
healthy|good for your body, or not ill|Fruit is a healthy snack.|🥗
sore throat|a pain that makes it hard to swallow|I can't sing because I have a sore throat.|
rest|stop working and relax|The doctor told me to rest.|
exercise|things you do to stay strong and fit|You should do more exercise.|🏋️
break|damage a bone so it is in two pieces|How did you break your arm?|`]
},
B1: {
  work: ['Work and jobs', `
apply for|ask for a job by writing or filling in a form|She decided to apply for the job.|
employer|a person or company that pays people to work|My employer is very flexible.|
salary|the money you get every month for your work|He was offered a higher salary.|
colleague|a person you work with|I often have lunch with a colleague.|
interview|a meeting where they ask you about yourself|The interview lasted almost an hour.|
part-time|working only some hours of the day or week|I'm looking for a part-time job.|
retire|stop working because of your age|My uncle wants to retire at sixty.|
experience|knowledge you get from doing something|Do you have any experience with children?|
deadline|the latest time to finish something|We managed to meet the deadline.|
be responsible for|have the duty to look after something|She is responsible for the whole team.|`],
  environment: ['The environment', `
pollution|dirty air, water or land|Air pollution is a serious problem here.|
recycle|use old material again to make new things|We recycle all our plastic bottles.|♻️
waste|use more of something than you need|Try not to waste water.|
climate|the usual weather in a place over many years|The climate is changing quickly.|
protect|keep something safe from harm|We must protect the forests.|
flood|a lot of water covering dry land|The flood destroyed several houses.|🌊
endangered|in danger of disappearing for ever|The tiger is an endangered animal.|🐅
rubbish|things you throw away|Someone left rubbish on the beach.|🗑️
reduce|make something smaller or less|We need to reduce our use of plastic.|
solar energy|power that comes from the sun|The school runs on solar energy.|☀️`],
  phrasal: ['Phrasal verbs', `
give up|stop doing something|He gave up smoking last year.|
look after|take care of someone or something|Could you look after my cat?|
find out|discover information|I found out the truth by accident.|
run out of|have no more of something|We have run out of milk.|
get on with|have a good relationship with|Do you get on with your sister?|
put off|move to a later time|They put off the meeting until Monday.|
turn down|say no to an offer|She turned down the job offer.|
grow up|become an adult|I grew up in a small village.|
look forward to|feel happy about a future event|I look forward to hearing from you.|
set off|start a journey|We set off early in the morning.|`],
  people: ['Describing people', `
reliable|you can trust this person to do what they say|You need reliable friends in life.|
generous|happy to give money, time or help|It was generous of you to pay.|
stubborn|not wanting to change your mind|My grandfather is as stubborn as a mule.|
confident|sure that you can do something well|She sounded confident on the phone.|
polite|with good manners|He was too polite to complain.|
selfish|thinking only about yourself|It would be selfish to keep it all.|
sensible|making good decisions, practical|Wear sensible shoes for the walk.|
ambitious|really wanting to be successful|He is ambitious and works hard.|
shy|nervous with people you don't know|I was very shy as a child.|
cheerful|happy, and showing it|The nurse had a cheerful smile.|`]
},
B2: {
  media: ['News and media', `
headline|the title of a news story in large letters|The headline was completely misleading.|📰
source|the person or place information comes from|Always check the source of a story.|
biased|unfairly supporting one side|The report was clearly biased.|
coverage|the way the news reports an event|The coverage of the election was excellent.|
go viral|spread very quickly online|Nobody expected the video to go viral.|
censor|remove parts that are not allowed|The film was heavily censored.|
reveal|make secret information known|The article revealed the names of the owners.|
allegedly|people say so, but it is not proved|He allegedly stole the painting.|
broadcast|send out on TV or radio|The concert was broadcast live.|
eyewitness|a person who saw an event happen|An eyewitness described the accident to police.|`],
  mind: ['Thinking and opinion', `
assume|believe something is true without proof|I assumed you had already eaten.|
convince|make someone believe something|You will never convince me of that.|
doubt|feel not sure that something is true|I doubt whether they will come.|
point out|tell someone a fact they may have missed|She pointed out a mistake in my essay.|
reluctant|not really wanting to do something|He was reluctant to answer the question.|
consider|think carefully about|Have you considered moving abroad?|
misunderstanding|when somebody gets the wrong meaning|There has been a slight misunderstanding.|
jump to conclusions|decide too quickly without all the facts|Let's not jump to conclusions.|
reasonable|fair and sensible|That seems like a reasonable price.|
insight|a deep understanding of something|The book gives an insight into prison life.|`],
  success: ['Success and failure', `
achieve|succeed in doing something after effort|She has achieved all her goals.|
setback|a problem that delays your progress|The injury was a serious setback.|
overcome|deal with a problem successfully|He overcame his fear of flying.|
persevere|keep trying although it is hard|You have to persevere to succeed.|
fall through|fail to happen, about a plan|Our holiday plans fell through.|
breakthrough|an important discovery or step forward|Scientists have made a major breakthrough.|
pay off|bring good results after work|All that hard work finally paid off.|
capable of|having the ability to do|She is capable of much more.|
struggle|try hard to do something difficult|Many students struggle with spelling.|
outcome|the final result of something|We are still waiting for the outcome.|`],
  city: ['Modern life', `
commute|travel to work and back every day|I commute to the city by train.|🚆
convenient|easy to use or suitable for your plans|The new app is extremely convenient.|
affordable|not too expensive|It is hard to find affordable housing.|
lifestyle|the way a person lives|He leads a very active lifestyle.|
keep up with|move or learn as fast as|I can't keep up with technology.|
rely on|need and trust|We rely on our phones too much.|
consumer|a person who buys things|Consumers are spending less this year.|
trend|a general change or fashion|There is a growing trend towards online study.|
cut down on|do or use less of|I'm trying to cut down on sugar.|
work-life balance|enough time for both your job and yourself|A good work-life balance matters to me.|`]
},
C1: {
  argue: ['Building an argument', `
undermine|make something weaker, often slowly|Constant criticism can undermine confidence.|
compelling|so strong or interesting that you accept it|She made a compelling case for change.|
flawed|having a mistake or weakness in it|The whole theory is deeply flawed.|
advocate|publicly support an idea|He has long advocated free education.|
concede|admit, often unwillingly, that something is true|The minister conceded that mistakes were made.|
far-fetched|very unlikely to be true|His excuse sounded rather far-fetched.|
underlying|real but not easy to notice|We must address the underlying cause.|
refute|prove that something is wrong|No one has been able to refute her claims.|
inevitable|certain to happen|Some delays are inevitable.|
nuance|a very small but important difference|The translation loses the nuance of the original.|`],
  character: ['Character and attitude', `
resilient|able to recover quickly after difficulty|Children are often remarkably resilient.|
meticulous|very careful about every detail|She keeps meticulous records of her work.|
aloof|not friendly; keeping a distance|He seemed aloof at first.|
candid|honest and open, even when it is awkward|Thank you for being so candid with me.|
gullible|too ready to believe what people say|Only a gullible person would fall for that.|
headstrong|determined to do things your own way|She was a headstrong teenager.|
conscientious|careful to do your work well|He is a conscientious student.|
condescending|behaving as if you are better than others|I found his tone condescending.|
versatile|able to do many different things|She is an incredibly versatile actor.|
self-effacing|modest; not wanting attention|The champion was charming and self-effacing.|`],
  idioms: ['Idioms', `
a blessing in disguise|something that seems bad but turns out well|Losing that job was a blessing in disguise.|
be on the fence|not be able to decide|I am still on the fence about moving.|
cut corners|do a job badly to save time or money|The builders had clearly cut corners.|
bite the bullet|do something unpleasant that you can't avoid|I bit the bullet and called the dentist.|🦷
a drop in the ocean|an amount too small to matter|The donation was a drop in the ocean.|🌊
once in a blue moon|very rarely|We only eat out once in a blue moon.|🌕
get out of hand|become impossible to control|The party soon got out of hand.|
the last straw|the final problem that makes you give up|His rude reply was the last straw.|
read between the lines|find a meaning that is not said openly|You have to read between the lines.|
go the extra mile|make more effort than expected|Good teachers always go the extra mile.|`],
  society: ['Society', `
inequality|an unfair difference between groups|The gap shows a growing inequality.|
affluent|rich, with a high standard of living|They live in an affluent suburb.|
scrutiny|careful and critical examination|The deal came under intense scrutiny.|
curb|limit or control something harmful|The city hopes to curb car use.|
stigma|shame that society connects with something|There is still a stigma around failure.|
grassroots|coming from ordinary people, not leaders|It began as a grassroots movement.|
unprecedented|never having happened before|The storm caused unprecedented damage.|
tackle|try to deal with a difficult problem|New laws were passed to tackle corruption.|
sustainable|able to continue without harming the planet|We need a more sustainable economy.|🌱
widespread|existing in many places or among many people|The decision met with widespread approval.|`]
}
};
/* Russian for the beginner words, in the same order as the sets above */
const RU = {
 "family": "мать, мама|отец, папа|сестра|брат|бабушка|дедушка|малыш, младенец|муж|жена|друг, подруга",
 "food": "хлеб|сыр|яйцо|яблоко|рис|рыба|вода|молоко|чай|суп",
 "day": "вставать|завтракать|идти в школу|делать домашнее задание|готовить ужин|смотреть телевизор|принимать душ|ложиться спать|читать книгу|играть в футбол",
 "house": "кухня|спальня|ванная комната|стул|дверь|окно|кровать|диван|лампа|сад",
 "clothes": "рубашка|туфли, обувь|шапка, шляпа|платье|пальто|носки|брюки|очки|перчатки|сумка",
 "animals": "собака|кошка|птица|лошадь|корова|лев|слон|обезьяна|кролик|змея"
};
export const LEVELS = ['A1','A2','B1','B2','C1'];
export const SETS = Object.fromEntries(LEVELS.map(l => [l, Object.entries(W[l]).map(([id, [title, raw]]) => ({
  id, title, level: l,
  words: raw.trim().split('\n').map((x, n) => { const [w, m, s, e] = x.split('|'); return {alt: ALT[s], ru: l === 'A1' ? (RU[id] || '').split('|')[n] || '' : '', w, m, s, e: e || '', key: l + ':' + w, level: l, set: id}; })
}))]));
export const ALLWORDS = LEVELS.flatMap(l => SETS[l].flatMap(s => s.words));
export const LEVEL_INFO = {
  A1: ['Beginner', 'You can introduce yourself, talk about your family and your day, and ask for simple things.'],
  A2: ['Elementary', 'You can shop, travel, describe your last weekend and make simple plans with friends.'],
  B1: ['Intermediate', 'You can tell stories, give your opinion, and manage most situations when you travel.'],
  B2: ['Upper-intermediate', 'You can follow films and news, discuss real topics and speak without long pauses.'],
  C1: ['Advanced', 'You can argue a point, catch humour and nuance, and use English for study or work.']
};
/* first option is the right one; the page shuffles them */
export const TEST = {
A1: [['My name ___ Daniel.','is','are','am','be'],['She ___ two brothers.','has','have','is','does'],['___ you like coffee?','Do','Does','Are','Is'],['There ___ three books on the table.','are','is','be','has'],["I get up ___ seven o'clock.",'at','on','in','to']],
A2: [['Yesterday we ___ to the beach.','went','go','gone','goes'],["I'm ___ than my brother.",'taller','more tall','tallest','tall'],["Be quiet! The baby ___.",'is sleeping','sleeps','sleep','slept'],["You ___ smoke in a hospital. It isn't allowed.","mustn't","don't have to","needn't",'might'],['How ___ sugar do you need?','much','many','few','lot']],
B1: [['I ___ in this city since 2015.','have lived','live','am living','lived'],["If it ___ tomorrow, we'll stay at home.",'rains','will rain','rained','would rain'],['This bridge ___ in 1902.','was built','built','has built','is building'],['She asked me ___.','where I lived','where did I live','where do I live','where lived I'],['He gave ___ smoking last year.','up','off','over','down']],
B2: [['If I had studied harder, I ___ the exam last week.','would have passed','would pass','will pass','had passed'],['He denied ___ the money.','taking','to take','take','took'],['By next June, she ___ here for ten years.','will have worked','will work','has worked','is working'],['___ the rain, the match went ahead.','Despite','Although','However','Even'],["I'm not used to ___ up so early.",'getting','get','got','have got']],
C1: [['Not until I got home ___ that my phone was missing.','did I realise','I realised','I did realise','realised I'],['Had we known about the delay, we ___ a later train.','would have taken','will take','had taken','took'],['The evidence is far ___ conclusive.','from','to','off','by'],['She has a natural ___ for languages.','flair','gist','glimpse','hint'],['He is widely ___ as the best player of his generation.','regarded','claimed','thought','believed']]
};
