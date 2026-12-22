// The CrazyGames copy earns money, so nothing in it carries the name of a real school, team, transit company or person.
// Longest first: [real, made up]. The build stops if a name from REAL is still in the finished files.
export const NAMES = [
  ['CONCORDIA UNIVERSITY · DOWNTOWN', 'POUTINIA UNIVERSITY · DOWNTOWN'], ['JOHN MOLSON SCHOOL OF BUSINESS', 'MAPLESON SCHOOL OF BUSINESS'], ['HENRY F. HALL BUILDING', 'BIG HALL BUILDING'],
  ['John Molson', 'Mapleson'], ['GREY NUNS RESIDENCE', 'GREY GEESE RESIDENCE'], ['McLENNAN LIBRARY', 'McMAPLE LIBRARY'], ['RODDICK GATES', 'MOOSE GATES'], ['FENNELL CAMPUS', 'HILLTOP CAMPUS'], ['THE JOYCE CENTRE', 'THE TOQUE CENTRE'],
  ['LEARNING SQUARE', 'STUDY SQUARE'], ['RODGERS CENTRE', 'SORRY CENTRE'], ['REDPATH', 'REDLEAF'],
  ['Concordia', 'Poutinia'], ['CONCORDIA', 'POUTINIA'], ['McGill', 'McMoose'], ['McGILL', 'McMOOSE'], ['SHERIDAN', 'BEAVERLY'], ['Sheridan', 'Beaverly'], ['MOHAWK', 'STEELTOWN'], ['LOYOLA', 'MAPLEWOOD'],
  ['Justin Trudeau', 'JUST MARRIED'], ['& Katy Perry', 'SORRY, EH!'], ['JUSTIN SAYS HI!', 'HI FROM THE GROOM!'], ['KATY SAYS BONJOUR!', 'BONJOUR FROM THE BRIDE!'],
  ["LET'S GO, BLUE JAYS!", "LET'S GO, CANADA!"], ['GO HABS GO!', 'GO MOOSE GO!'], ['C-TRAIN TOSS!', 'TRAIN TOSS!'], ['STM 747', 'BUS 747'], ['STM 24', 'BUS 24'], ["'STM'", "'BUS'"], ["['GO']", "['EH!']"], ['TTC 97', 'BUS 97'], ["'TTC'", "'BUS'"],
];
export const REAL = /Concordia|CONCORDIA|M[Cc]G(ill|ILL)|Sheridan|SHERIDAN|Mohawk|MOHAWK|Loyola|LOYOLA|Molson|MOLSON|RODDICK|McLENNAN|REDPATH|FENNELL|Trudeau|Katy|KATY|JUSTIN|BLUE JAYS|\bHABS\b|RODGERS|\bSTM\b|\bTTC\b|C-TRAIN|Tim Hortons|University of Toronto|double-double-game|googletagmanager|gstatic/;

export const SCHOOLS = `{
  Ontario: \`University of Tobogganing;UofTobog;#1e3765|Beaverly College;Beaverly;#00539b|Steeltown College;Steeltown;#e57200|Loonie Tech;Loonie;#ffd54f|Zamboni Polytechnic;Zamboni;#5b2d8a\`,
  Québec: \`Poutinia University;Poutinia;#912338|McMoose University;McMoose;#ed1b2f|Université du Bonhomme;Bonhomme;#0057ac\`,
  'British Columbia': \`Rainy Coast University;Rainy Coast;#002145|Orca Bay University;Orca Bay;#0f766e\`,
  Alberta: \`Flapjack University;Flapjack;#d6001c|Dinosaur Polytechnic;Dino Tech;#007c41\`,
  Saskatchewan: \`Flatland University;Flatland;#c58a00\`, Manitoba: \`Mosquito University;Mosquito;#4f2d19\`, 'Nova Scotia': \`Lobster University;Lobster;#b5121b\`,
}`;
export const CROWD = [
  ['poutinia-university', 'university-of-tobogganing', 'beaverly-college', 'mcmoose-university', 'loonie-tech'],
  ['flapjack-university', 'orca-bay-university', 'dinosaur-polytechnic', 'rainy-coast-university', null],
];
