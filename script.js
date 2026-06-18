// Revision Football v3: CSV loading plus the main turn system.

const playerOneInput = document.querySelector("#player-one-name");
const playerTwoInput = document.querySelector("#player-two-name");
const questionLimitInput = document.querySelector("#question-limit");
const csvUploadInput = document.querySelector("#csv-upload");
const startGameButton = document.querySelector("#start-game");
const submitAnswerButton = document.querySelector("#submit-answer");
const shootButton = document.querySelector("#shoot");
const moveForwardButton = document.querySelector("#move-forward");
const resetGameButton = document.querySelector("#reset-game");

const playerOneLabel = document.querySelector("#player-one-label");
const playerTwoLabel = document.querySelector("#player-two-label");
const playerOneScore = document.querySelector("#player-one-score");
const playerTwoScore = document.querySelector("#player-two-score");
const turnDisplay = document.querySelector("#turn-display");
const positionDisplay = document.querySelector("#position-display");
const shotChanceDisplay = document.querySelector("#shot-chance-display");
const questionDisplay = document.querySelector("#question-display");
const answerInput = document.querySelector("#answer-input");
const gameLog = document.querySelector("#game-log");
const questionsLoadedDisplay = document.querySelector("#questions-loaded");
const setupError = document.querySelector("#setup-error");
const ball = document.querySelector("#ball");

const shotTable = [
  { label: "Halfway line", chance: 5, ballLeft: 50 },
  { label: "Opposition half", chance: 15, ballLeft: 62 },
  { label: "Final third", chance: 30, ballLeft: 72 },
  { label: "Edge of the area", chance: 50, ballLeft: 82 },
  { label: "Inside the area", chance: 70, ballLeft: 89 },
  { label: "In the box", chance: 85, ballLeft: 94 }
];

let loadedQuestions = [];

const gameState = {
  players: [],
  scores: [0, 0],
  currentPlayerIndex: 0,
  opponentPlayerIndex: 1,
  ballProgress: 0,
  currentQuestion: null,
  questionCount: 0,
  questionLimit: 0,
  isStealAttempt: false,
  gameOver: false,
  awaitingPlayerAction: false,
  hasStarted: false
};

function normaliseAnswer(answer) {
  return answer.toLowerCase().trim().replace(/\s+/g, " ");
}

function addLogEntry(message) {
  const entry = document.createElement("p");
  entry.textContent = message;
  gameLog.prepend(entry);
}

function showError(message) {
  setupError.textContent = message;
}

function clearError() {
  setupError.textContent = "";
}

function updateQuestionsLoadedDisplay() {
  questionsLoadedDisplay.textContent = `Questions loaded: ${loadedQuestions.length}`;
}

function parseCsvRows(csvText) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let index = 0; index < csvText.length; index += 1) {
    const character = csvText[index];
    const nextCharacter = csvText[index + 1];

    if (character === '"' && inQuotes && nextCharacter === '"') {
      field += '"';
      index += 1;
    } else if (character === '"') {
      inQuotes = !inQuotes;
    } else if (character === "," && !inQuotes) {
      row.push(field);
      field = "";
    } else if ((character === "\n" || character === "\r") && !inQuotes) {
      if (character === "\r" && nextCharacter === "\n") {
        index += 1;
      }
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += character;
    }
  }

  if (inQuotes) {
    throw new Error("CSV contains an unclosed quoted field.");
  }

  row.push(field);
  rows.push(row);

  return rows.filter((csvRow) => csvRow.some((cell) => cell.trim() !== ""));
}

function parseQuestionsCsv(csvText) {
  const rows = parseCsvRows(csvText);

  if (rows.length < 2) {
    throw new Error("CSV must include a header row and at least one question row.");
  }

  const headers = rows[0].map((header) => header.trim().toLowerCase());

  for (const requiredHeader of ["question", "answer"]) {
    if (!headers.includes(requiredHeader)) {
      throw new Error(`CSV is missing the required "${requiredHeader}" column.`);
    }
  }

  const questionIndex = headers.indexOf("question");
  const answerIndex = headers.indexOf("answer");
  const topicIndex = headers.indexOf("topic");
  const difficultyIndex = headers.indexOf("difficulty");

  return rows.slice(1).map((row, rowIndex) => {
    const question = row[questionIndex]?.trim() || "";
    const answerField = row[answerIndex]?.trim() || "";

    if (!question) {
      throw new Error(`Row ${rowIndex + 2} is missing a question.`);
    }

    if (!answerField) {
      throw new Error(`Row ${rowIndex + 2} is missing an answer.`);
    }

    const answers = answerField
      .split("|")
      .map(normaliseAnswer)
      .filter(Boolean);

    if (answers.length === 0) {
      throw new Error(`Row ${rowIndex + 2} does not contain a valid answer.`);
    }

    return {
      question,
      answers,
      topic: topicIndex >= 0 ? row[topicIndex]?.trim() || "" : "",
      difficulty: difficultyIndex >= 0 ? row[difficultyIndex]?.trim() || "" : "",
      used: false
    };
  });
}

function loadQuestionsFromFile() {
  const file = csvUploadInput.files[0];

  loadedQuestions = [];
  updateQuestionsLoadedDisplay();
  clearError();
  resetMatchStateOnly();
  updateDisplay();

  if (!file) {
    return;
  }

  const reader = new FileReader();

  reader.addEventListener("load", () => {
    try {
      loadedQuestions = parseQuestionsCsv(reader.result);
      updateQuestionsLoadedDisplay();
      questionDisplay.textContent = "Questions loaded. Start the game to see the first question.";
      addLogEntry(`Loaded ${loadedQuestions.length} question(s) from ${file.name}.`);
      clearError();
    } catch (error) {
      loadedQuestions = [];
      updateQuestionsLoadedDisplay();
      showError(error.message);
      addLogEntry(`CSV error: ${error.message}`);
    }
  });

  reader.addEventListener("error", () => {
    loadedQuestions = [];
    updateQuestionsLoadedDisplay();
    showError("Could not read the selected CSV file.");
    addLogEntry("CSV error: could not read the selected file.");
  });

  reader.readAsText(file);
}

function validateStartSetup() {
  const playerOneName = playerOneInput.value.trim();
  const playerTwoName = playerTwoInput.value.trim();
  const questionLimit = Number(questionLimitInput.value);

  if (!playerOneName || !playerTwoName) {
    return "Enter names for both players before starting.";
  }

  if (loadedQuestions.length === 0) {
    return "Load at least one valid question from a CSV file before starting.";
  }

  if (!Number.isInteger(questionLimit) || questionLimit <= 0) {
    return "Question limit must be a positive whole number.";
  }

  return "";
}

function coinToss() {
  return Math.random() < 0.5 ? 0 : 1;
}

function getCurrentPlayerName() {
  return gameState.players[gameState.currentPlayerIndex] || "Player";
}

function getOpponentPlayerName() {
  return gameState.players[gameState.opponentPlayerIndex] || "Opponent";
}

function getUnusedQuestions() {
  return loadedQuestions.filter((question) => !question.used);
}

function getShotInfo() {
  return shotTable[gameState.ballProgress];
}

function getBallLeft() {
  const left = getShotInfo().ballLeft;
  return gameState.currentPlayerIndex === 0 ? left : 100 - left;
}

function startGame() {
  const validationMessage = validateStartSetup();

  if (validationMessage) {
    showError(validationMessage);
    addLogEntry(validationMessage);
    return;
  }

  clearError();
  gameLog.innerHTML = "";

  loadedQuestions.forEach((question) => {
    question.used = false;
  });

  const starterIndex = coinToss();

  gameState.players = [playerOneInput.value.trim(), playerTwoInput.value.trim()];
  gameState.scores = [0, 0];
  gameState.currentPlayerIndex = starterIndex;
  gameState.opponentPlayerIndex = starterIndex === 0 ? 1 : 0;
  gameState.questionLimit = Number(questionLimitInput.value);
  gameState.questionCount = 0;
  gameState.isStealAttempt = false;
  gameState.gameOver = false;
  gameState.awaitingPlayerAction = false;
  gameState.hasStarted = true;
  resetBall();

  playerOneLabel.textContent = gameState.players[0];
  playerTwoLabel.textContent = gameState.players[1];

  addLogEntry(`Coin toss: ${getCurrentPlayerName()} starts with the ball.`);
  addLogEntry(`First to 3 goals wins. Question limit: ${gameState.questionLimit}.`);
  loadNextQuestion();
  updateDisplay();
}

function loadNextQuestion() {
  if (gameState.gameOver) {
    return;
  }

  if (gameState.questionCount >= gameState.questionLimit) {
    endGame("Full time: the question limit has been reached.");
    return;
  }

  const unusedQuestions = getUnusedQuestions();

  if (unusedQuestions.length === 0) {
    endGame("Full time: there are no unused questions left.");
    return;
  }

  const randomIndex = Math.floor(Math.random() * unusedQuestions.length);
  gameState.currentQuestion = unusedQuestions[randomIndex];
  gameState.currentQuestion.used = true;
  gameState.questionCount += 1;
  gameState.isStealAttempt = false;
  gameState.awaitingPlayerAction = false;
  answerInput.value = "";

  addLogEntry(`Question ${gameState.questionCount}: ${getCurrentPlayerName()} to answer.`);
  updateDisplay();
}

function checkAnswer() {
  if (gameState.gameOver || !gameState.currentQuestion) {
    addLogEntry("Start the game before submitting an answer.");
    return;
  }

  if (gameState.awaitingPlayerAction) {
    addLogEntry(`${getCurrentPlayerName()} must choose move forward or shoot.`);
    return;
  }

  const submittedAnswer = normaliseAnswer(answerInput.value);

  if (!submittedAnswer) {
    addLogEntry("No answer entered yet.");
    return;
  }

  answerInput.value = "";

  const isCorrect = gameState.currentQuestion.answers.includes(submittedAnswer);

  if (gameState.isStealAttempt) {
    handleStealAttempt(isCorrect);
  } else if (isCorrect) {
    handleCorrectAnswer();
  } else {
    handleIncorrectAnswer();
  }

  updateDisplay();
}

function handleCorrectAnswer() {
  gameState.ballProgress = Math.min(gameState.ballProgress + 1, 5);
  gameState.awaitingPlayerAction = true;

  addLogEntry(`${getCurrentPlayerName()} answered correctly.`);

  if (gameState.ballProgress === 5) {
    addLogEntry(`${getCurrentPlayerName()} is in the box and must shoot.`);
  } else {
    addLogEntry(`${getCurrentPlayerName()} can move forward or shoot.`);
  }
}

function handleIncorrectAnswer() {
  addLogEntry(`${getCurrentPlayerName()} answered incorrectly. ${getOpponentPlayerName()} can steal.`);

  const originalPlayerIndex = gameState.currentPlayerIndex;
  gameState.currentPlayerIndex = gameState.opponentPlayerIndex;
  gameState.opponentPlayerIndex = originalPlayerIndex;
  gameState.isStealAttempt = true;
  gameState.awaitingPlayerAction = false;
}

function handleStealAttempt(isCorrect) {
  if (isCorrect) {
    addLogEntry(`${getCurrentPlayerName()} stole possession with the correct answer.`);
    resetBall();
    gameState.isStealAttempt = false;
    loadNextQuestion();
    return;
  }

  const correctAnswer = gameState.currentQuestion.answers[0];
  addLogEntry(`${getCurrentPlayerName()} missed the steal. Correct answer: ${correctAnswer}.`);
  switchPossession();
  gameState.isStealAttempt = false;
  loadNextQuestion();
}

function moveForward() {
  if (!canChooseMoveForward()) {
    return;
  }

  addLogEntry(`${getCurrentPlayerName()} moves forward to ${getShotInfo().label}.`);
  gameState.awaitingPlayerAction = false;
  loadNextQuestion();
  updateDisplay();
}

function shoot() {
  if (!canShoot()) {
    return;
  }

  const shooterName = getCurrentPlayerName();
  const shotChance = getShotInfo().chance;
  const scored = Math.random() * 100 < shotChance;

  if (scored) {
    gameState.scores[gameState.currentPlayerIndex] += 1;
    addLogEntry(`${shooterName} shoots from ${getShotInfo().label} and scores.`);
  } else {
    addLogEntry(`${shooterName} shoots from ${getShotInfo().label} and misses.`);
  }

  resetBall();
  switchPossession();
  gameState.awaitingPlayerAction = false;

  if (gameState.scores.some((score) => score >= 3)) {
    endGame(`${shooterName} reached 3 goals.`);
    updateDisplay();
    return;
  }

  loadNextQuestion();
  updateDisplay();
}

function resetBall() {
  gameState.ballProgress = 0;
}

function switchPossession() {
  const previousPlayerIndex = gameState.currentPlayerIndex;
  gameState.currentPlayerIndex = gameState.opponentPlayerIndex;
  gameState.opponentPlayerIndex = previousPlayerIndex;
}

function canChooseMoveForward() {
  return (
    gameState.hasStarted &&
    !gameState.gameOver &&
    gameState.awaitingPlayerAction &&
    gameState.ballProgress < 5
  );
}

function canShoot() {
  return gameState.hasStarted && !gameState.gameOver && gameState.awaitingPlayerAction;
}

function updateDisplay() {
  const shotInfo = getShotInfo();

  playerOneScore.textContent = gameState.scores[0];
  playerTwoScore.textContent = gameState.scores[1];
  turnDisplay.textContent = gameState.gameOver
    ? "Full time"
    : gameState.hasStarted
      ? `${getCurrentPlayerName()}${gameState.isStealAttempt ? " (steal attempt)" : ""}`
      : "Waiting to start";
  positionDisplay.textContent = shotInfo.label;
  shotChanceDisplay.textContent = `${shotInfo.chance}%`;
  ball.style.left = `${getBallLeft()}%`;

  if (gameState.currentQuestion && !gameState.gameOver) {
    questionDisplay.textContent = `Q${gameState.questionCount}/${gameState.questionLimit}: ${gameState.currentQuestion.question}`;
  }

  submitAnswerButton.disabled = !gameState.hasStarted || gameState.gameOver || gameState.awaitingPlayerAction;
  answerInput.disabled = !gameState.hasStarted || gameState.gameOver || gameState.awaitingPlayerAction;
  moveForwardButton.disabled = !canChooseMoveForward();
  shootButton.disabled = !canShoot();
}

function endGame(reason) {
  gameState.gameOver = true;
  gameState.awaitingPlayerAction = false;

  const [playerOneGoals, playerTwoGoals] = gameState.scores;
  let resultMessage = "The game is a draw.";

  if (playerOneGoals > playerTwoGoals) {
    resultMessage = `${gameState.players[0]} wins.`;
  } else if (playerTwoGoals > playerOneGoals) {
    resultMessage = `${gameState.players[1]} wins.`;
  }

  questionDisplay.textContent = `${reason} ${resultMessage}`;
  addLogEntry(resultMessage);
  addLogEntry(reason);
}

function resetMatchStateOnly() {
  gameState.players = [];
  gameState.scores = [0, 0];
  gameState.currentPlayerIndex = 0;
  gameState.opponentPlayerIndex = 1;
  gameState.currentQuestion = null;
  gameState.questionCount = 0;
  gameState.questionLimit = 0;
  gameState.isStealAttempt = false;
  gameState.gameOver = false;
  gameState.awaitingPlayerAction = false;
  gameState.hasStarted = false;
  resetBall();
}

function resetGame() {
  clearError();
  resetMatchStateOnly();
  loadedQuestions.forEach((question) => {
    question.used = false;
  });
  playerOneLabel.textContent = "Player 1";
  playerTwoLabel.textContent = "Player 2";
  questionDisplay.textContent = "Start the game to load a revision question.";
  answerInput.value = "";
  gameLog.innerHTML = "<p>Game events will appear here.</p>";
  updateDisplay();
}

csvUploadInput.addEventListener("change", loadQuestionsFromFile);
startGameButton.addEventListener("click", startGame);
submitAnswerButton.addEventListener("click", checkAnswer);
moveForwardButton.addEventListener("click", moveForward);
shootButton.addEventListener("click", shoot);
resetGameButton.addEventListener("click", resetGame);

updateDisplay();
