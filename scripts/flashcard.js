// Flashcard (Flip Card) View State
const FLASHCARD_SHOW_OPTIONS_KEY = 'beequiz-flashcard-show-options';
let flashcardOrder = [];
let flashcardDeck = [];
let flashcardIdx = 0;
let flashcardFlipped = false;
let flashcardCompleted = false;
let flashcardFilter = 'all';
let flashcardStatus = new Map(); // questionId -> 'known' | 'learning'
let flashcardShowOptions = false;

function bindFlashcardEvents() {
    document.addEventListener('keydown', handleFlashcardShortcut);
    flashcardShowOptions = readStorageItem(FLASHCARD_SHOW_OPTIONS_KEY) === 'true';
    const showOptionsToggle = document.getElementById('flashcard-show-options');
    if (showOptionsToggle) {
        showOptionsToggle.checked = flashcardShowOptions;
        showOptionsToggle.addEventListener('change', event => {
            setFlashcardShowOptions(Boolean(event.target.checked));
        });
    }
    const card = document.getElementById('flashcard-card');
    if (card) {
        card.addEventListener('click', event => {
            if (event.target?.closest?.('button, a')) return;
            if (typeof window !== 'undefined' && window.getSelection?.()?.toString().trim()) return;
            flipFlashcard();
        });
        card.addEventListener('keydown', event => {
            if (event.key === 'Enter') {
                event.preventDefault();
                flipFlashcard();
            }
        });
    }
}

function setFlashcardShowOptions(enabled) {
    flashcardShowOptions = Boolean(enabled);
    const showOptionsToggle = document.getElementById('flashcard-show-options');
    if (showOptionsToggle) showOptionsToggle.checked = flashcardShowOptions;
    writeStorageItem(FLASHCARD_SHOW_OPTIONS_KEY, String(flashcardShowOptions));
    renderFlashcard(0);
}

function initFlashcards(questions) {
    flashcardOrder = Array.isArray(questions) ? [...questions] : [];
    flashcardStatus = new Map();
    flashcardFilter = 'all';
    flashcardDeck = [...flashcardOrder];
    flashcardIdx = 0;
    flashcardFlipped = false;
    flashcardCompleted = false;
    renderFlashcard(0);
}

function getFlashcardFilteredQuestions(filter = flashcardFilter) {
    if (filter === 'learning') {
        return flashcardOrder.filter(q => flashcardStatus.get(q.id) === 'learning');
    }
    if (filter === 'starred') {
        return flashcardOrder.filter(q => bookmarks.has(q.id));
    }
    return [...flashcardOrder];
}

function updateFlashcardControls() {
    const totalAll = flashcardOrder.length;
    let knownCount = 0;
    let learningCount = 0;
    for (const q of flashcardOrder) {
        const status = flashcardStatus.get(q.id);
        if (status === 'known') knownCount++;
        else if (status === 'learning') learningCount++;
    }
    const starredCount = flashcardOrder.filter(q => bookmarks.has(q.id)).length;

    const allBtn = document.getElementById('flashcard-filter-all');
    const learningBtn = document.getElementById('flashcard-filter-learning');
    const starredBtn = document.getElementById('flashcard-filter-starred');

    if (allBtn) {
        allBtn.textContent = `Tất cả thẻ (${totalAll})`;
        allBtn.classList.toggle('is-active', flashcardFilter === 'all');
    }
    if (learningBtn) {
        learningBtn.textContent = `Chưa thuộc (${learningCount})`;
        learningBtn.disabled = learningCount === 0;
        learningBtn.classList.toggle('is-active', flashcardFilter === 'learning');
    }
    if (starredBtn) {
        starredBtn.textContent = `Gắn sao (${starredCount})`;
        starredBtn.disabled = starredCount === 0;
        starredBtn.classList.toggle('is-active', flashcardFilter === 'starred');
    }

    const learningBadge = document.getElementById('flashcard-learning-badge');
    const knownBadge = document.getElementById('flashcard-known-badge');
    if (learningBadge) learningBadge.textContent = `Chưa thuộc: ${learningCount}`;
    if (knownBadge) knownBadge.textContent = `Đã thuộc: ${knownCount}`;
}

function updateFlashcardBookmarkButtons(question) {
    const starred = Boolean(question && bookmarks.has(question.id));
    for (const id of ['flashcard-bookmark-front', 'flashcard-bookmark-back']) {
        const btn = document.getElementById(id);
        if (!btn) continue;
        btn.setAttribute('aria-pressed', String(starred));
        btn.setAttribute('aria-label', starred ? 'Bỏ gắn sao thẻ này' : 'Gắn sao thẻ này');
        btn.classList.toggle('text-pink', starred);
        btn.title = starred ? 'Bỏ gắn sao thẻ này' : 'Gắn sao thẻ này để học lại';
        btn.innerHTML = `<i class="${starred ? 'fa-solid' : 'fa-regular'} fa-star" aria-hidden="true"></i>`;
    }
}

function syncFlashcardView() {
    if (!quizData || !flashcardOrder.length) return;
    if (flashcardFilter === 'starred') {
        const starred = getFlashcardFilteredQuestions('starred');
        if (!starred.length) {
            flashcardFilter = 'all';
            flashcardDeck = [...flashcardOrder];
            flashcardIdx = 0;
            flashcardFlipped = false;
            flashcardCompleted = false;
        } else {
            const currentId = flashcardDeck[flashcardIdx]?.id;
            flashcardDeck = starred;
            const nextPos = flashcardDeck.findIndex(q => q.id === currentId);
            if (nextPos >= 0) flashcardIdx = nextPos;
            else if (flashcardIdx >= flashcardDeck.length) flashcardIdx = flashcardDeck.length - 1;
        }
    }
    renderFlashcard(0);
}

function renderFlashcard(direction = 0) {
    updateFlashcardControls();
    if (!quizData || !flashcardOrder.length) return;

    if (!flashcardDeck.length) {
        if (flashcardFilter !== 'all') {
            flashcardFilter = 'all';
            flashcardDeck = [...flashcardOrder];
            flashcardIdx = 0;
            flashcardFlipped = false;
            flashcardCompleted = false;
            updateFlashcardControls();
        } else {
            return;
        }
    }

    if (flashcardCompleted) {
        showFlashcardResult();
        return;
    }

    const total = flashcardDeck.length;
    flashcardIdx = Math.max(0, Math.min(flashcardIdx, total - 1));
    const q = flashcardDeck[flashcardIdx];

    document.getElementById('flashcard-stage').classList.remove('hidden');
    document.getElementById('flashcard-result-card').classList.add('hidden');

    // Progress
    document.getElementById('flashcard-progress-text').textContent = `Thẻ ${flashcardIdx + 1} / ${total}`;
    document.getElementById('flashcard-progress-bar').style.width = `${((flashcardIdx + 1) / total) * 100}%`;

    // Status label & rating buttons
    const currentStatus = flashcardStatus.get(q.id);
    const statusLabel = document.getElementById('flashcard-card-status');
    if (statusLabel) {
        statusLabel.textContent = currentStatus === 'known'
            ? '✓ Đã thuộc'
            : currentStatus === 'learning'
                ? '• Đang học'
                : '';
    }
    document.getElementById('flashcard-mark-learning')?.classList.toggle('is-selected', currentStatus === 'learning');
    document.getElementById('flashcard-mark-known')?.classList.toggle('is-selected', currentStatus === 'known');

    // Front: Question (+ optional all answer choices)
    const questionText = document.getElementById('flashcard-question-text');
    questionText.textContent = q.content;
    questionText.classList.toggle('text-center', !flashcardShowOptions);
    questionText.classList.toggle('text-left', flashcardShowOptions);
    questionText.classList.toggle('w-full', flashcardShowOptions);
    document.getElementById('flashcard-multi-badge')?.classList.toggle('hidden', !isMultiAnswerQuestion(q));

    const frontOptions = document.getElementById('flashcard-front-options');
    if (frontOptions) {
        frontOptions.replaceChildren();
        if (flashcardShowOptions) {
            frontOptions.classList.remove('hidden');
            getOrderedAnswers(q).forEach((ans, index) => {
                const option = document.createElement('p');
                option.className = 'flashcard-front-option';
                option.textContent = `${String.fromCharCode(65 + index)}. ${ans.content}`;
                frontOptions.appendChild(option);
            });
        } else {
            frontOptions.classList.add('hidden');
        }
    }

    // Back: Correct answer(s) + explanation
    const answerList = document.getElementById('flashcard-answer-list');
    answerList.replaceChildren();
    const correctAnswers = q.answersList.filter(a => a.is_correct);
    if (correctAnswers.length === 1) {
        const box = document.createElement('div');
        box.className = 'flashcard-answer-item flashcard-answer-single';
        box.textContent = correctAnswers[0].content;
        answerList.appendChild(box);
    } else if (correctAnswers.length > 1) {
        correctAnswers.forEach(ans => {
            const item = document.createElement('div');
            item.className = 'flashcard-answer-item';
            const check = document.createElement('span');
            check.className = 'w-5 h-5 rounded-full bg-brand text-white flex items-center justify-center shrink-0 text-xs mt-0.5';
            check.textContent = '✓';
            const text = document.createElement('span');
            text.textContent = ans.content;
            item.append(check, text);
            answerList.appendChild(item);
        });
    } else {
        const empty = document.createElement('div');
        empty.className = 'flashcard-answer-item flashcard-answer-single';
        empty.textContent = 'Chưa có đáp án đúng cho câu hỏi này.';
        answerList.appendChild(empty);
    }

    const expBox = document.getElementById('flashcard-explanation-box');
    const expText = document.getElementById('flashcard-explanation-text');
    const explanation = (q.explanation || '').trim();
    if (explanation) {
        expBox.classList.remove('hidden');
        expText.textContent = explanation;
    } else {
        expBox.classList.add('hidden');
        expText.textContent = '';
    }

    // Flip state
    applyFlashcardFlipDom();
    updateFlashcardBookmarkButtons(q);

    // Navigation buttons
    document.getElementById('flashcard-prev-btn').disabled = flashcardIdx === 0;
    const nextBtn = document.getElementById('flashcard-next-btn');
    if (flashcardIdx === total - 1) {
        nextBtn.innerHTML = `Hoàn thành <i class="fa-solid fa-check ml-1"></i>`;
    } else {
        nextBtn.innerHTML = `Thẻ tiếp <i class="fa-solid fa-arrow-right ml-1"></i>`;
    }

    if (direction) {
        const offset = Math.sign(direction) * 18;
        const scene = document.querySelector?.('#flashcard-stage .flashcard-scene');
        if (scene) {
            runUiMotion(scene, [
                { opacity: 0, transform: `translateX(${offset}px)` },
                { opacity: 1, transform: 'translateX(0)' },
            ], { duration: 240 });
        }
    }
}

function applyFlashcardFlipDom() {
    const card = document.getElementById('flashcard-card');
    if (!card) return;
    card.classList.toggle('is-flipped', flashcardFlipped);
    card.setAttribute('aria-pressed', String(flashcardFlipped));
    card.setAttribute('aria-label', flashcardFlipped ? 'Nhấn để lật lại câu hỏi' : 'Nhấn để lật thẻ xem đáp án');
}

function flipFlashcard(forceState) {
    if (!quizData || !flashcardDeck.length || flashcardCompleted) return;
    flashcardFlipped = typeof forceState === 'boolean' ? forceState : !flashcardFlipped;
    applyFlashcardFlipDom();
}

function navigateFlashcard(step) {
    if (!quizData || !flashcardDeck.length) return;
    const total = flashcardDeck.length;
    if (flashcardIdx + step >= total) {
        flashcardCompleted = true;
        flashcardFlipped = false;
        showFlashcardResult();
        return;
    }
    const targetIdx = Math.max(0, flashcardIdx + step);
    if (targetIdx === flashcardIdx && !flashcardCompleted) return;
    flashcardIdx = targetIdx;
    flashcardFlipped = false;
    flashcardCompleted = false;
    renderFlashcard(step);
}

function rateFlashcard(status) {
    if (!quizData || !flashcardDeck.length || flashcardCompleted) return;
    if (!['known', 'learning'].includes(status)) return;
    const q = flashcardDeck[flashcardIdx];
    if (!q) return;
    flashcardStatus.set(q.id, status);
    updateFlashcardControls();
    navigateFlashcard(1);
}

function setFlashcardFilter(filter) {
    if (!quizData || !['all', 'learning', 'starred'].includes(filter)) return;
    const filtered = getFlashcardFilteredQuestions(filter);
    if (!filtered.length && filter !== 'all') return;
    flashcardFilter = filter;
    flashcardDeck = filtered;
    flashcardIdx = 0;
    flashcardFlipped = false;
    flashcardCompleted = false;
    renderFlashcard(0);
}

function shuffleFlashcards() {
    if (!quizData || !flashcardOrder.length) return;
    const shuffled = fisherYates(flashcardOrder);
    if (flashcardOrder.length > 1 && shuffled.every((q, i) => q === flashcardOrder[i])) {
        shuffled.push(shuffled.shift());
    }
    flashcardOrder = shuffled;
    flashcardDeck = getFlashcardFilteredQuestions(flashcardFilter);
    flashcardIdx = 0;
    flashcardFlipped = false;
    flashcardCompleted = false;
    renderFlashcard(0);
}

function resetFlashcards() {
    if (!quizData || !flashcardOrder.length) return;
    flashcardStatus.clear();
    flashcardFilter = 'all';
    flashcardDeck = [...flashcardOrder];
    flashcardIdx = 0;
    flashcardFlipped = false;
    flashcardCompleted = false;
    renderFlashcard(0);
}

function toggleCurrentFlashcardBookmark(event) {
    event?.stopPropagation?.();
    if (!quizData || !flashcardDeck.length || flashcardCompleted) return;
    const q = flashcardDeck[flashcardIdx];
    if (q) toggleBookmark(q.id);
}

function showFlashcardResult() {
    document.getElementById('flashcard-stage').classList.add('hidden');
    document.getElementById('flashcard-result-card').classList.remove('hidden');

    const total = flashcardDeck.length;
    const knownInDeck = flashcardDeck.filter(q => flashcardStatus.get(q.id) === 'known').length;
    const learningInDeck = flashcardDeck.filter(q => flashcardStatus.get(q.id) === 'learning').length;
    const totalLearning = flashcardOrder.filter(q => flashcardStatus.get(q.id) === 'learning').length;

    const title = document.getElementById('flashcard-result-title');
    if (flashcardFilter === 'learning') {
        title.textContent = 'Hoàn thành ôn thẻ chưa thuộc!';
    } else if (flashcardFilter === 'starred') {
        title.textContent = 'Hoàn thành ôn thẻ gắn sao!';
    } else {
        title.textContent = 'Hoàn thành lượt lật thẻ!';
    }

    const summaryParts = [`Đã xem hết ${total} thẻ.`];
    if (knownInDeck || learningInDeck) {
        summaryParts.push(`Đã thuộc: ${knownInDeck} · Chưa thuộc: ${learningInDeck}.`);
    }
    document.getElementById('flashcard-result-summary').textContent = summaryParts.join(' ');

    const studyLearningBtn = document.getElementById('flashcard-study-learning-btn');
    if (studyLearningBtn) {
        studyLearningBtn.classList.toggle('hidden', totalLearning === 0);
        studyLearningBtn.innerHTML = `<i class="fa-solid fa-fire mr-1.5"></i>Ôn thẻ chưa thuộc (${totalLearning})`;
    }

    updateFlashcardControls();
    runUiMotion(document.getElementById('flashcard-result-card'), [
        { opacity: 0, transform: 'translateY(12px) scale(.98)' },
        { opacity: 1, transform: 'translateY(0) scale(1)' },
    ], { duration: 340 });
}

function handleFlashcardShortcut(event) {
    if (event.defaultPrevented || event.repeat || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    if (!quizData || activeView !== 'flashcard' || flashcardCompleted) return;
    if (document.getElementById('flashcard-view').classList.contains('hidden') ||
        document.getElementById('flashcard-stage').classList.contains('hidden') ||
        !document.getElementById('subject-dropdown').classList.contains('hidden')) return;

    const target = event.target;
    if (target?.isContentEditable || target?.closest('input, textarea, select, [role="textbox"]')) return;

    if (event.key === ' ' || event.key === 'Spacebar' || event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        if ((event.key === ' ' || event.key === 'Spacebar') && target?.closest('button, a') && !target.closest('#flashcard-card')) return;
        event.preventDefault();
        flipFlashcard();
    } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        navigateFlashcard(-1);
    } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        navigateFlashcard(1);
    } else if (event.key === '1') {
        event.preventDefault();
        rateFlashcard('learning');
    } else if (event.key === '2') {
        event.preventDefault();
        rateFlashcard('known');
    }
}

