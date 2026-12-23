export type OpQuizCategory = 'all' | 'action' | 'romance' | 'comedy' | 'scifi' | 'fantasy' | 'sports' | 'classic' | 'modern';

export interface OpQuizEntry {
  id: number;
  idMal: number;
  title: string;
  year: number;
  genres: string[];
  category: Exclude<OpQuizCategory, 'all'>;
}

export const OP_QUIZ_POOL: OpQuizEntry[] = [
  {
    "id": 16498,
    "idMal": 16498,
    "title": "Attack on Titan",
    "year": 2013,
    "genres": [
      "Action",
      "Drama"
    ],
    "category": "action"
  },
  {
    "id": 101922,
    "idMal": 38000,
    "title": "Demon Slayer: Kimetsu no Yaiba",
    "year": 2019,
    "genres": [
      "Action",
      "Adventure"
    ],
    "category": "action"
  },
  {
    "id": 113415,
    "idMal": 40748,
    "title": "JUJUTSU KAISEN",
    "year": 2020,
    "genres": [
      "Action",
      "Drama"
    ],
    "category": "action"
  },
  {
    "id": 21459,
    "idMal": 31964,
    "title": "My Hero Academia",
    "year": 2016,
    "genres": [
      "Action",
      "Adventure"
    ],
    "category": "action"
  },
  {
    "id": 11061,
    "idMal": 11061,
    "title": "Hunter x Hunter (2011)",
    "year": 2011,
    "genres": [
      "Action",
      "Adventure"
    ],
    "category": "action"
  },
  {
    "id": 21087,
    "idMal": 30276,
    "title": "One-Punch Man",
    "year": 2015,
    "genres": [
      "Action",
      "Comedy"
    ],
    "category": "action"
  },
  {
    "id": 21,
    "idMal": 21,
    "title": "ONE PIECE",
    "year": 1999,
    "genres": [
      "Action",
      "Adventure"
    ],
    "category": "action"
  },
  {
    "id": 20605,
    "idMal": 22319,
    "title": "Tokyo Ghoul",
    "year": 2014,
    "genres": [
      "Action",
      "Drama"
    ],
    "category": "action"
  },
  {
    "id": 5114,
    "idMal": 5114,
    "title": "Fullmetal Alchemist: Brotherhood",
    "year": 2009,
    "genres": [
      "Action",
      "Adventure"
    ],
    "category": "action"
  },
  {
    "id": 20,
    "idMal": 20,
    "title": "Naruto",
    "year": 2002,
    "genres": [
      "Action",
      "Adventure"
    ],
    "category": "action"
  },
  {
    "id": 11757,
    "idMal": 11757,
    "title": "Sword Art Online",
    "year": 2012,
    "genres": [
      "Action",
      "Adventure"
    ],
    "category": "action"
  },
  {
    "id": 127230,
    "idMal": 44511,
    "title": "Chainsaw Man",
    "year": 2022,
    "genres": [
      "Action",
      "Drama"
    ],
    "category": "action"
  },
  {
    "id": 21355,
    "idMal": 31240,
    "title": "Re:ZERO -Starting Life in Another World-",
    "year": 2016,
    "genres": [
      "Action",
      "Adventure"
    ],
    "category": "action"
  },
  {
    "id": 21507,
    "idMal": 32182,
    "title": "Mob Psycho 100",
    "year": 2016,
    "genres": [
      "Action",
      "Comedy"
    ],
    "category": "action"
  },
  {
    "id": 20755,
    "idMal": 24833,
    "title": "Assassination Classroom",
    "year": 2015,
    "genres": [
      "Action",
      "Comedy"
    ],
    "category": "action"
  },
  {
    "id": 97940,
    "idMal": 34572,
    "title": "Black Clover",
    "year": 2017,
    "genres": [
      "Action",
      "Adventure"
    ],
    "category": "action"
  },
  {
    "id": 20665,
    "idMal": 23273,
    "title": "Your lie in April",
    "year": 2014,
    "genres": [
      "Drama",
      "Music"
    ],
    "category": "romance"
  },
  {
    "id": 101291,
    "idMal": 37450,
    "title": "Rascal Does Not Dream of Bunny Girl Senpai",
    "year": 2018,
    "genres": [
      "Comedy",
      "Drama"
    ],
    "category": "romance"
  },
  {
    "id": 101921,
    "idMal": 37999,
    "title": "Kaguya-sama: Love is War",
    "year": 2019,
    "genres": [
      "Comedy",
      "Psychological"
    ],
    "category": "romance"
  },
  {
    "id": 124080,
    "idMal": 42897,
    "title": "Horimiya",
    "year": 2021,
    "genres": [
      "Comedy",
      "Romance"
    ],
    "category": "romance"
  },
  {
    "id": 4224,
    "idMal": 4224,
    "title": "Toradora!",
    "year": 2008,
    "genres": [
      "Comedy",
      "Drama"
    ],
    "category": "romance"
  },
  {
    "id": 99423,
    "idMal": 35849,
    "title": "DARLING in the FRANXX",
    "year": 2018,
    "genres": [
      "Action",
      "Drama"
    ],
    "category": "romance"
  },
  {
    "id": 120120,
    "idMal": 42249,
    "title": "Tokyo Revengers",
    "year": 2021,
    "genres": [
      "Action",
      "Drama"
    ],
    "category": "romance"
  },
  {
    "id": 132405,
    "idMal": 48736,
    "title": "My Dress-Up Darling",
    "year": 2022,
    "genres": [
      "Comedy",
      "Ecchi"
    ],
    "category": "romance"
  },
  {
    "id": 20997,
    "idMal": 28999,
    "title": "Charlotte",
    "year": 2015,
    "genres": [
      "Comedy",
      "Drama"
    ],
    "category": "romance"
  },
  {
    "id": 171018,
    "idMal": 57334,
    "title": "DAN DA DAN",
    "year": 2024,
    "genres": [
      "Action",
      "Comedy"
    ],
    "category": "romance"
  },
  {
    "id": 15809,
    "idMal": 15809,
    "title": "The Devil is a Part-Timer!",
    "year": 2013,
    "genres": [
      "Comedy",
      "Fantasy"
    ],
    "category": "romance"
  },
  {
    "id": 9989,
    "idMal": 9989,
    "title": "Anohana: The Flower We Saw That Day",
    "year": 2011,
    "genres": [
      "Drama",
      "Romance"
    ],
    "category": "romance"
  },
  {
    "id": 14813,
    "idMal": 14813,
    "title": "My Teen Romantic Comedy SNAFU",
    "year": 2013,
    "genres": [
      "Comedy",
      "Drama"
    ],
    "category": "romance"
  },
  {
    "id": 2001,
    "idMal": 2001,
    "title": "Gurren Lagann",
    "year": 2007,
    "genres": [
      "Action",
      "Comedy"
    ],
    "category": "romance"
  },
  {
    "id": 14741,
    "idMal": 14741,
    "title": "Love, Chunibyo & Other Delusions",
    "year": 2012,
    "genres": [
      "Comedy",
      "Drama"
    ],
    "category": "romance"
  },
  {
    "id": 12189,
    "idMal": 12189,
    "title": "Hyouka",
    "year": 2012,
    "genres": [
      "Mystery",
      "Romance"
    ],
    "category": "romance"
  },
  {
    "id": 140960,
    "idMal": 50265,
    "title": "SPY x FAMILY",
    "year": 2022,
    "genres": [
      "Action",
      "Comedy"
    ],
    "category": "comedy"
  },
  {
    "id": 105333,
    "idMal": 38691,
    "title": "Dr. STONE",
    "year": 2019,
    "genres": [
      "Action",
      "Adventure"
    ],
    "category": "comedy"
  },
  {
    "id": 19815,
    "idMal": 19815,
    "title": "No Game, No Life",
    "year": 2014,
    "genres": [
      "Adventure",
      "Comedy"
    ],
    "category": "comedy"
  },
  {
    "id": 20447,
    "idMal": 20507,
    "title": "Noragami",
    "year": 2014,
    "genres": [
      "Action",
      "Adventure"
    ],
    "category": "comedy"
  },
  {
    "id": 20789,
    "idMal": 23755,
    "title": "The Seven Deadly Sins",
    "year": 2014,
    "genres": [
      "Action",
      "Adventure"
    ],
    "category": "comedy"
  },
  {
    "id": 101280,
    "idMal": 37430,
    "title": "That Time I Got Reincarnated as a Slime",
    "year": 2018,
    "genres": [
      "Action",
      "Adventure"
    ],
    "category": "comedy"
  },
  {
    "id": 6547,
    "idMal": 6547,
    "title": "Angel Beats!",
    "year": 2010,
    "genres": [
      "Action",
      "Comedy"
    ],
    "category": "comedy"
  },
  {
    "id": 21311,
    "idMal": 31478,
    "title": "Bungo Stray Dogs",
    "year": 2016,
    "genres": [
      "Action",
      "Comedy"
    ],
    "category": "comedy"
  },
  {
    "id": 18679,
    "idMal": 18679,
    "title": "Kill la Kill",
    "year": 2013,
    "genres": [
      "Action",
      "Comedy"
    ],
    "category": "comedy"
  },
  {
    "id": 20923,
    "idMal": 28171,
    "title": "Food Wars!",
    "year": 2015,
    "genres": [
      "Comedy",
      "Ecchi"
    ],
    "category": "comedy"
  },
  {
    "id": 9253,
    "idMal": 9253,
    "title": "Steins;Gate",
    "year": 2011,
    "genres": [
      "Drama",
      "Psychological"
    ],
    "category": "scifi"
  },
  {
    "id": 1575,
    "idMal": 1575,
    "title": "Code Geass: Lelouch of the Rebellion",
    "year": 2006,
    "genres": [
      "Action",
      "Drama"
    ],
    "category": "scifi"
  },
  {
    "id": 20623,
    "idMal": 22535,
    "title": "Parasyte -the maxim-",
    "year": 2014,
    "genres": [
      "Action",
      "Drama"
    ],
    "category": "scifi"
  },
  {
    "id": 30,
    "idMal": 30,
    "title": "Neon Genesis Evangelion",
    "year": 1995,
    "genres": [
      "Action",
      "Drama"
    ],
    "category": "scifi"
  },
  {
    "id": 105310,
    "idMal": 38671,
    "title": "Fire Force",
    "year": 2019,
    "genres": [
      "Action",
      "Drama"
    ],
    "category": "scifi"
  },
  {
    "id": 1,
    "idMal": 1,
    "title": "Cowboy Bebop",
    "year": 1998,
    "genres": [
      "Action",
      "Adventure"
    ],
    "category": "scifi"
  },
  {
    "id": 97986,
    "idMal": 34599,
    "title": "Made in Abyss",
    "year": 2017,
    "genres": [
      "Adventure",
      "Drama"
    ],
    "category": "scifi"
  },
  {
    "id": 13601,
    "idMal": 13601,
    "title": "PSYCHO-PASS",
    "year": 2012,
    "genres": [
      "Action",
      "Psychological"
    ],
    "category": "scifi"
  },
  {
    "id": 116589,
    "idMal": 41457,
    "title": "86 EIGHTY-SIX",
    "year": 2021,
    "genres": [
      "Action",
      "Drama"
    ],
    "category": "scifi"
  },
  {
    "id": 918,
    "idMal": 918,
    "title": "Gintama",
    "year": 2006,
    "genres": [
      "Action",
      "Comedy"
    ],
    "category": "scifi"
  },
  {
    "id": 153288,
    "idMal": 52588,
    "title": "Kaiju No. 8",
    "year": 2024,
    "genres": [
      "Action",
      "Sci-Fi"
    ],
    "category": "scifi"
  },
  {
    "id": 124845,
    "idMal": 43299,
    "title": "WONDER EGG PRIORITY",
    "year": 2021,
    "genres": [
      "Action",
      "Drama"
    ],
    "category": "scifi"
  },
  {
    "id": 20458,
    "idMal": 20785,
    "title": "The Irregular at Magic High School",
    "year": 2014,
    "genres": [
      "Action",
      "Romance"
    ],
    "category": "scifi"
  },
  {
    "id": 20872,
    "idMal": 27775,
    "title": "Plastic Memories",
    "year": 2015,
    "genres": [
      "Drama",
      "Romance"
    ],
    "category": "scifi"
  },
  {
    "id": 339,
    "idMal": 339,
    "title": "Serial Experiments Lain",
    "year": 1998,
    "genres": [
      "Drama",
      "Mystery"
    ],
    "category": "scifi"
  },
  {
    "id": 6880,
    "idMal": 6880,
    "title": "Deadman Wonderland",
    "year": 2011,
    "genres": [
      "Action",
      "Drama"
    ],
    "category": "scifi"
  },
  {
    "id": 101759,
    "idMal": 37779,
    "title": "The Promised Neverland",
    "year": 2019,
    "genres": [
      "Drama",
      "Fantasy"
    ],
    "category": "fantasy"
  },
  {
    "id": 21827,
    "idMal": 33352,
    "title": "Violet Evergarden",
    "year": 2018,
    "genres": [
      "Drama",
      "Fantasy"
    ],
    "category": "fantasy"
  },
  {
    "id": 20613,
    "idMal": 22199,
    "title": "Akame ga Kill!",
    "year": 2014,
    "genres": [
      "Action",
      "Adventure"
    ],
    "category": "fantasy"
  },
  {
    "id": 154587,
    "idMal": 52991,
    "title": "Frieren: Beyond Journey’s End",
    "year": 2023,
    "genres": [
      "Adventure",
      "Drama"
    ],
    "category": "fantasy"
  },
  {
    "id": 108465,
    "idMal": 39535,
    "title": "Mushoku Tensei: Jobless Reincarnation",
    "year": 2021,
    "genres": [
      "Adventure",
      "Drama"
    ],
    "category": "fantasy"
  },
  {
    "id": 99263,
    "idMal": 35790,
    "title": "The Rising of the Shield Hero",
    "year": 2019,
    "genres": [
      "Action",
      "Adventure"
    ],
    "category": "fantasy"
  },
  {
    "id": 151807,
    "idMal": 52299,
    "title": "Solo Leveling",
    "year": 2024,
    "genres": [
      "Action",
      "Adventure"
    ],
    "category": "fantasy"
  },
  {
    "id": 9919,
    "idMal": 9919,
    "title": "Blue Exorcist",
    "year": 2011,
    "genres": [
      "Action",
      "Fantasy"
    ],
    "category": "fantasy"
  },
  {
    "id": 20832,
    "idMal": 29803,
    "title": "Overlord",
    "year": 2015,
    "genres": [
      "Action",
      "Adventure"
    ],
    "category": "fantasy"
  },
  {
    "id": 3588,
    "idMal": 3588,
    "title": "Soul Eater",
    "year": 2008,
    "genres": [
      "Action",
      "Adventure"
    ],
    "category": "fantasy"
  },
  {
    "id": 137822,
    "idMal": 49596,
    "title": "BLUE LOCK",
    "year": 2022,
    "genres": [
      "Action",
      "Drama"
    ],
    "category": "sports"
  },
  {
    "id": 11771,
    "idMal": 11771,
    "title": "Kuroko’s Basketball",
    "year": 2012,
    "genres": [
      "Comedy",
      "Sports"
    ],
    "category": "sports"
  },
  {
    "id": 100922,
    "idMal": 37105,
    "title": "Grand Blue Dreaming",
    "year": 2018,
    "genres": [
      "Comedy",
      "Slice of Life"
    ],
    "category": "sports"
  },
  {
    "id": 124153,
    "idMal": 42923,
    "title": "SK8 the Infinity",
    "year": 2021,
    "genres": [
      "Action",
      "Drama"
    ],
    "category": "sports"
  },
  {
    "id": 18507,
    "idMal": 18507,
    "title": "Free! -Iwatobi Swim Club-",
    "year": 2013,
    "genres": [
      "Comedy",
      "Drama"
    ],
    "category": "sports"
  },
  {
    "id": 263,
    "idMal": 263,
    "title": "Hajime no Ippo: The Fighting!",
    "year": 2000,
    "genres": [
      "Comedy",
      "Drama"
    ],
    "category": "sports"
  },
  {
    "id": 100298,
    "idMal": 36563,
    "title": "Megalobox",
    "year": 2018,
    "genres": [
      "Action",
      "Drama"
    ],
    "category": "sports"
  },
  {
    "id": 20607,
    "idMal": 22135,
    "title": "Ping Pong the Animation",
    "year": 2014,
    "genres": [
      "Drama",
      "Psychological"
    ],
    "category": "sports"
  },
  {
    "id": 10800,
    "idMal": 10800,
    "title": "Chihayafuru",
    "year": 2011,
    "genres": [
      "Drama",
      "Romance"
    ],
    "category": "sports"
  },
  {
    "id": 185,
    "idMal": 185,
    "title": "Initial D 1st Stage",
    "year": 1998,
    "genres": [
      "Action",
      "Drama"
    ],
    "category": "sports"
  },
  {
    "id": 101903,
    "idMal": 37965,
    "title": "Run with the Wind",
    "year": 2018,
    "genres": [
      "Drama",
      "Sports"
    ],
    "category": "sports"
  },
  {
    "id": 134732,
    "idMal": 49052,
    "title": "Aoashi",
    "year": 2022,
    "genres": [
      "Drama",
      "Sports"
    ],
    "category": "sports"
  },
  {
    "id": 98514,
    "idMal": 35249,
    "title": "Umamusume: Pretty Derby",
    "year": 2018,
    "genres": [
      "Drama",
      "Music"
    ],
    "category": "sports"
  },
  {
    "id": 14131,
    "idMal": 14131,
    "title": "Girls und Panzer",
    "year": 2012,
    "genres": [
      "Action",
      "Comedy"
    ],
    "category": "sports"
  },
  {
    "id": 98005,
    "idMal": 34636,
    "title": "Welcome to the Ballroom",
    "year": 2017,
    "genres": [
      "Drama",
      "Romance"
    ],
    "category": "sports"
  },
  {
    "id": 104052,
    "idMal": 37972,
    "title": "Stars Align",
    "year": 2019,
    "genres": [
      "Drama",
      "Slice of Life"
    ],
    "category": "sports"
  },
  {
    "id": 1535,
    "idMal": 1535,
    "title": "Death Note",
    "year": 2006,
    "genres": [
      "Mystery",
      "Psychological"
    ],
    "category": "classic"
  },
  {
    "id": 269,
    "idMal": 269,
    "title": "Bleach",
    "year": 2004,
    "genres": [
      "Action",
      "Adventure"
    ],
    "category": "classic"
  },
  {
    "id": 6702,
    "idMal": 6702,
    "title": "Fairy Tail",
    "year": 2009,
    "genres": [
      "Action",
      "Adventure"
    ],
    "category": "classic"
  },
  {
    "id": 19,
    "idMal": 19,
    "title": "Monster",
    "year": 2004,
    "genres": [
      "Drama",
      "Horror"
    ],
    "category": "classic"
  },
  {
    "id": 5081,
    "idMal": 5081,
    "title": "Bakemonogatari",
    "year": 2009,
    "genres": [
      "Comedy",
      "Drama"
    ],
    "category": "classic"
  },
  {
    "id": 2167,
    "idMal": 2167,
    "title": "Clannad",
    "year": 2007,
    "genres": [
      "Comedy",
      "Drama"
    ],
    "category": "classic"
  },
  {
    "id": 205,
    "idMal": 205,
    "title": "Samurai Champloo",
    "year": 2004,
    "genres": [
      "Action",
      "Adventure"
    ],
    "category": "classic"
  },
  {
    "id": 5680,
    "idMal": 5680,
    "title": "K-ON!",
    "year": 2009,
    "genres": [
      "Comedy",
      "Music"
    ],
    "category": "classic"
  },
  {
    "id": 226,
    "idMal": 226,
    "title": "Elfen Lied",
    "year": 2004,
    "genres": [
      "Action",
      "Drama"
    ],
    "category": "classic"
  },
  {
    "id": 4898,
    "idMal": 4898,
    "title": "Black Butler",
    "year": 2008,
    "genres": [
      "Action",
      "Comedy"
    ],
    "category": "classic"
  },
  {
    "id": 813,
    "idMal": 813,
    "title": "Dragon Ball Z",
    "year": 1989,
    "genres": [
      "Action",
      "Adventure"
    ],
    "category": "classic"
  },
  {
    "id": 853,
    "idMal": 853,
    "title": "Ouran High School Host Club",
    "year": 2006,
    "genres": [
      "Comedy",
      "Drama"
    ],
    "category": "classic"
  },
  {
    "id": 6045,
    "idMal": 6045,
    "title": "Kimi ni Todoke: From Me to You",
    "year": 2009,
    "genres": [
      "Comedy",
      "Drama"
    ],
    "category": "classic"
  },
  {
    "id": 889,
    "idMal": 889,
    "title": "Black Lagoon",
    "year": 2006,
    "genres": [
      "Action",
      "Adventure"
    ],
    "category": "classic"
  },
  {
    "id": 877,
    "idMal": 877,
    "title": "NANA",
    "year": 2006,
    "genres": [
      "Drama",
      "Music"
    ],
    "category": "classic"
  },
  {
    "id": 128893,
    "idMal": 46569,
    "title": "Hell’s Paradise",
    "year": 2023,
    "genres": [
      "Action",
      "Adventure"
    ],
    "category": "modern"
  },
  {
    "id": 161645,
    "idMal": 54492,
    "title": "The Apothecary Diaries",
    "year": 2023,
    "genres": [
      "Drama",
      "Mystery"
    ],
    "category": "modern"
  },
  {
    "id": 150672,
    "idMal": 52034,
    "title": "OSHI NO KO",
    "year": 2023,
    "genres": [
      "Drama",
      "Mystery"
    ],
    "category": "modern"
  },
  {
    "id": 130298,
    "idMal": 48316,
    "title": "The Eminence in Shadow",
    "year": 2022,
    "genres": [
      "Action",
      "Comedy"
    ],
    "category": "modern"
  },
  {
    "id": 133965,
    "idMal": 48926,
    "title": "Komi Can’t Communicate",
    "year": 2021,
    "genres": [
      "Comedy",
      "Romance"
    ],
    "category": "modern"
  },
  {
    "id": 114535,
    "idMal": 41025,
    "title": "To Your Eternity",
    "year": 2021,
    "genres": [
      "Adventure",
      "Drama"
    ],
    "category": "modern"
  },
  {
    "id": 151801,
    "idMal": 52211,
    "title": "MASHLE: MAGIC AND MUSCLES",
    "year": 2023,
    "genres": [
      "Action",
      "Comedy"
    ],
    "category": "modern"
  },
  {
    "id": 141391,
    "idMal": 50346,
    "title": "Call of the Night",
    "year": 2022,
    "genres": [
      "Comedy",
      "Psychological"
    ],
    "category": "modern"
  },
  {
    "id": 130003,
    "idMal": 47917,
    "title": "BOCCHI THE ROCK!",
    "year": 2022,
    "genres": [
      "Comedy",
      "Music"
    ],
    "category": "modern"
  },
  {
    "id": 20464,
    "idMal": 20583,
    "title": "HAIKYU!!",
    "year": 2014,
    "genres": [
      "Comedy",
      "Sports"
    ],
    "category": "sports"
  },
  {
    "id": 162804,
    "idMal": 54744,
    "title": "Alya Sometimes Hides Her Feelings in Russian",
    "year": 2024,
    "genres": [
      "Comedy",
      "Romance"
    ],
    "category": "romance"
  },
  {
    "id": 153518,
    "idMal": 52701,
    "title": "Delicious in Dungeon",
    "year": 2024,
    "genres": [
      "Adventure",
      "Fantasy"
    ],
    "category": "fantasy"
  },
  {
    "id": 145665,
    "idMal": 51105,
    "title": "NieR:Automata Ver1.1a",
    "year": 2023,
    "genres": [
      "Action",
      "Sci-Fi"
    ],
    "category": "modern"
  }
];

export const DAILY_ANIME_IDS: number[] = [16498,101922,113415,21459,11061,21087,21,20605,5114,20,11757,127230,21355,21507,20755,97940,20665,101291,101921,124080,4224,99423,120120,132405,20997,171018,15809,9989,14813,2001,14741,12189,140960,105333,19815,20447,20789,101280,6547,21311,18679,20923,9253,1575,20623,30,105310,1,97986,13601,116589,918,153288,124845,20458,20872,339,6880,101759,21827,20613,154587,108465,99263,151807,9919,20832,3588,137822,11771,100922,124153,18507,263,100298,20607,10800,185,101903,134732,98514,14131,98005,104052,1535,269,6702,19,5081,2167,205,5680,226,4898,813,853,6045,889,877,128893,161645,150672,130298,133965,114535,151801,141391,130003,20464,162804,153518,145665];
