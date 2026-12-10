import test from 'node:test';
import assert from 'node:assert/strict';
import { deck, visit } from './test-support.mjs';

test('switching to flashcard view renders question on front, correct answer on back, and persists activeView', async () => {
    const storage = new Map();
    const first = visit(storage);
    await first.start();

    first.run("switchView('flashcard')");
    assert.equal(first.state().activeView, 'flashcard');
    assert.equal(first.node('flashcard-view').classList.contains('hidden'), false);
    assert.equal(first.node('quiz-view').classList.contains('hidden'), true);
    assert.equal(first.node('flashcard-question-text').textContent, 'Question 0');
    assert.equal(first.node('flashcard-answer-list').children.length, 1);
    assert.equal(first.node('flashcard-answer-list').children[0].textContent, 'Correct');
    assert.equal(first.node('flashcard-explanation-text').textContent, 'Explanation 0');
    assert.equal(first.node('flashcard-card').classList.contains('is-flipped'), false);

    // Reloading restores the flashcard tab.
    const second = visit(storage);
    await second.start();
    assert.equal(second.state().activeView, 'flashcard');
    assert.equal(second.node('flashcard-view').classList.contains('hidden'), false);
});

test('flipping, navigating, and keyboard shortcuts work like Quizlet without affecting quiz view', async () => {
    const app = visit();
    await app.start();
    app.run("switchView('flashcard')");

    // Space flips the card.
    assert.equal(app.press(' '), true);
    assert.equal(app.node('flashcard-card').classList.contains('is-flipped'), true);

    // ArrowUp flips it back.
    assert.equal(app.press('ArrowUp'), true);
    assert.equal(app.node('flashcard-card').classList.contains('is-flipped'), false);

    // ArrowRight moves to next card and resets flip state.
    app.run('flipFlashcard(true)');
    assert.equal(app.press('ArrowRight'), true);
    assert.equal(app.node('flashcard-question-text').textContent, 'Question 1');
    assert.equal(app.node('flashcard-card').classList.contains('is-flipped'), false);

    // ArrowLeft returns to card 0.
    assert.equal(app.press('ArrowLeft'), true);
    assert.equal(app.node('flashcard-question-text').textContent, 'Question 0');

    // Keys 1 and 2 rate learning/known and advance.
    assert.equal(app.press('1'), true);
    assert.equal(app.node('flashcard-question-text').textContent, 'Question 1');
    assert.equal(app.press('2'), true);
    assert.equal(app.node('flashcard-question-text').textContent, 'Question 2');
    assert.equal(app.node('flashcard-learning-badge').textContent, 'Chưa thuộc: 1');
    assert.equal(app.node('flashcard-known-badge').textContent, 'Đã thuộc: 1');
});

test('filtering by learning and starred cards, completing, shuffling, and resetting work properly', async () => {
    const app = visit();
    await app.start();
    app.run("switchView('flashcard')");

    // Rate all 4 cards: 0 learning, 1 known, 2 learning, 3 known.
    app.run("rateFlashcard('learning')");
    app.run("rateFlashcard('known')");
    app.run("rateFlashcard('learning')");
    app.run("rateFlashcard('known')");

    // Completion screen is shown after last card.
    assert.equal(app.node('flashcard-stage').classList.contains('hidden'), true);
    assert.equal(app.node('flashcard-result-card').classList.contains('hidden'), false);
    assert.equal(app.node('flashcard-study-learning-btn').classList.contains('hidden'), false);

    // Filter to only "Chưa thuộc" cards (0 and 2).
    app.run("setFlashcardFilter('learning')");
    assert.equal(app.node('flashcard-stage').classList.contains('hidden'), false);
    assert.equal(app.node('flashcard-progress-text').textContent, 'Thẻ 1 / 2');
    assert.equal(app.node('flashcard-question-text').textContent, 'Question 0');

    // Bookmark card 0 and filter by starred.
    app.run('toggleCurrentFlashcardBookmark()');
    assert.deepEqual(app.state().bookmarks, [0]);
    app.run("setFlashcardFilter('starred')");
    assert.equal(app.node('flashcard-progress-text').textContent, 'Thẻ 1 / 1');

    // Un-starring the only starred card falls back cleanly to all cards.
    app.run('toggleCurrentFlashcardBookmark()');
    assert.equal(app.node('flashcard-progress-text').textContent, 'Thẻ 1 / 4');

    // Shuffle changes card order without changing quiz order.
    const quizIdsBefore = app.state().ids;
    app.run('shuffleFlashcards()');
    const flashcardIds = JSON.parse(app.run('JSON.stringify(flashcardDeck.map(q => q.id))'));
    assert.notDeepEqual(flashcardIds, [0, 1, 2, 3]);
    assert.deepEqual(app.state().ids, quizIdsBefore);

    // Reset clears learning/known status.
    app.run('resetFlashcards()');
    assert.equal(app.node('flashcard-learning-badge').textContent, 'Chưa thuộc: 0');
    assert.equal(app.node('flashcard-known-badge').textContent, 'Đã thuộc: 0');
});

test('multi-answer question renders all correct answers on the back face', async () => {
    const multiDeck = {
        name: 'Multi deck',
        questionsList: [{
            id: 99,
            content: 'Pick two',
            explanation: '',
            answersList: [
                { id: 1, content: 'Right A', is_correct: true },
                { id: 2, content: 'Wrong', is_correct: false },
                { id: 3, content: 'Right B', is_correct: true },
            ],
        }],
    };
    const app = visit(new Map(), { 'data/a.json': multiDeck });
    await app.start();
    app.run("switchView('flashcard')");

    assert.equal(app.node('flashcard-multi-badge').classList.contains('hidden'), false);
    assert.equal(app.node('flashcard-answer-list').children.length, 2);
    assert.equal(app.node('flashcard-explanation-box').classList.contains('hidden'), true);
});

test('show-options checkbox toggles full answer choices on the front while keeping only correct answer on the back', async () => {
    const storage = new Map();
    const first = visit(storage);
    await first.start();
    first.run("switchView('flashcard')");

    // Unchecked by default: front shows only the question.
    assert.equal(first.node('flashcard-show-options').checked, false);
    assert.equal(first.node('flashcard-front-options').classList.contains('hidden'), true);
    assert.equal(first.node('flashcard-front-options').children.length, 0);

    // Checked: front shows all choices (A, B, C), back still shows only the correct answer.
    first.run('setFlashcardShowOptions(true)');
    assert.equal(first.node('flashcard-show-options').checked, true);
    assert.equal(first.node('flashcard-front-options').classList.contains('hidden'), false);
    assert.equal(first.node('flashcard-front-options').children.length, 3);
    assert.equal(first.node('flashcard-answer-list').children.length, 1);
    assert.equal(first.node('flashcard-answer-list').children[0].textContent, 'Correct');

    // Preference persists across reloads.
    const second = visit(storage);
    await second.start();
    assert.equal(second.node('flashcard-show-options').checked, true);
    assert.equal(second.node('flashcard-front-options').classList.contains('hidden'), false);
    assert.equal(second.node('flashcard-front-options').children.length, 3);

    // Unchecking hides choices again.
    second.run('setFlashcardShowOptions(false)');
    assert.equal(second.node('flashcard-front-options').classList.contains('hidden'), true);
    assert.equal(second.node('flashcard-front-options').children.length, 0);
});

