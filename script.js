document.addEventListener('DOMContentLoaded', () => {
    // --- 実験設定 ---
    const sequence = [2, 0, 3, 1, 2, 3, 0, 1, 3, 2, 1, 0];
    const trialsPerBlock = 36;
    const epochSize = 12;
    const blockStructure = ['practice', 'sequence', 'sequence', 'random', 'sequence'];
    const keyMapping = { 'd': 0, 'f': 1, 'j': 2, 'k': 3 };
    const validKeys = Object.keys(keyMapping);
    const ISI = 250;
    const TIMEOUT_DURATION = 2000;

    // --- DOM要素 ---
    const startButton = document.getElementById('start-button');
    const stimuli = [0, 1, 2, 3].map(i => document.getElementById(`stimulus-${i}`));
    const instructionsDiv = document.getElementById('instructions');
    const resultsDiv = document.getElementById('results');

    // --- 状態変数 ---
    let currentBlockIndex = 0;
    let currentTrialInBlock = 0;
    let currentStimulusIndex = -1;
    let startTime = 0;
    let trialTimeoutId = null;
    let blockData = {};
    let experimentActive = false;

    // --- イベントリスナー ---
    startButton.addEventListener('click', startGame);
    document.addEventListener('keydown', handleKeyPress);

    // --- 主要関数 ---
    function startGame() {
        startButton.style.display = 'none';
        instructionsDiv.innerHTML = '<p>課題中...</p>';
        resultsDiv.innerHTML = '';
        currentBlockIndex = 0;
        blockData = {};
        experimentActive = true;
        runBlock();
    }

    function runBlock() {
        if (currentBlockIndex >= blockStructure.length) {
            endExperiment();
            return;
        }
        const blockType = blockStructure[currentBlockIndex];
        const blockKey = `block_${currentBlockIndex}_${blockType}`;
        blockData[blockKey] = { rts: [], errors: 0, misses: 0, randomSequence: [] };

        if (blockType === 'random' || blockType === 'practice') {
            let sequence = [];
            for (let i = 0; i < 4; i++) {
                sequence.push(...Array(trialsPerBlock / 4).fill(i));
            }
            for (let i = sequence.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [sequence[i], sequence[j]] = [sequence[j], sequence[i]];
            }
            blockData[blockKey].randomSequence = sequence;
        }
        
        currentTrialInBlock = 0;
        instructionsDiv.innerHTML = `<p>ブロック ${currentBlockIndex + 1} / ${blockStructure.length} を開始します。</p>`;
        setTimeout(nextTrial, 3000);
    }

    function nextTrial() {
        if (currentTrialInBlock >= trialsPerBlock) {
            currentBlockIndex++;
            runBlock();
            return;
        }

        const blockType = blockStructure[currentBlockIndex];
        const blockKey = `block_${currentBlockIndex}_${blockType}`;

        if (blockType === 'sequence') {
            currentStimulusIndex = sequence[currentTrialInBlock % sequence.length];
        } else {
            currentStimulusIndex = blockData[blockKey].randomSequence[currentTrialInBlock];
        }
        
        stimuli.forEach(box => box.classList.remove('active'));
        
        setTimeout(() => {
            if (!experimentActive) return;
            stimuli[currentStimulusIndex].classList.add('active');
            startTime = performance.now();
            trialTimeoutId = setTimeout(handleMiss, TIMEOUT_DURATION);
        }, ISI);
        
        currentTrialInBlock++;
    }

    function handleKeyPress(e) {
        if (!experimentActive || startTime === 0 || !validKeys.includes(e.key)) return;

        // ★★★ 修正点3：キー入力時に即座に光を消す ★★★
        stimuli[currentStimulusIndex].classList.remove('active');
        clearTimeout(trialTimeoutId);

        const pressedIndex = keyMapping[e.key];
        const rt = performance.now() - startTime;
        const blockType = blockStructure[currentBlockIndex];
        const blockKey = `block_${currentBlockIndex}_${blockType}`;

        if (pressedIndex === currentStimulusIndex) {
            blockData[blockKey].rts.push(rt);
        } else {
            blockData[blockKey].errors++;
        }
        
        startTime = 0;
        nextTrial();
    }

    function handleMiss() {
        if (!experimentActive) return;

        // ★★★ 修正点3：タイムアウト時にも光を消す ★★★
        stimuli[currentStimulusIndex].classList.remove('active');
        
        const blockType = blockStructure[currentBlockIndex];
        const blockKey = `block_${currentBlockIndex}_${blockType}`;
        blockData[blockKey].misses++;
        
        startTime = 0;
        nextTrial();
    }

    function endExperiment() {
        experimentActive = false;
        if(trialTimeoutId) clearTimeout(trialTimeoutId);
        stimuli.forEach(box => box.classList.remove('active'));
        instructionsDiv.innerHTML = '<h2>課題終了！お疲れ様でした。</h2>';
        showDetailedResults();
        startButton.style.display = 'block';
        startButton.textContent = 'もう一度試す';
    }

    // --- 結果分析関数 ---
    const median = arr => {
        if (arr.length === 0) return NaN;
        const sorted = [...arr].sort((a, b) => a - b);
        const mid = Math.floor(sorted.length / 2);
        return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
    };

    function calculateEpochMedians(rts, size) {
        const epochMedians = [];
        for (let i = 0; i < rts.length; i += size) {
            const chunk = rts.slice(i, i + size);
            epochMedians.push(median(chunk));
        }
        return epochMedians;
    }

    function showDetailedResults() {
        let resultsHTML = '<h2>詳細分析結果</h2>';
        // ★★★ 修正点2：テーブルヘッダーから「タイプ」を削除 ★★★
        resultsHTML += '<h3>学習曲線データ (エポック毎の反応時間中央値 [ms])</h3>';
        resultsHTML += `<table border="1">
            <tr><th>ブロック</th><th>エポック1</th><th>エポック2</th><th>エポック3</th><th>エラー率</th></tr>`;
        
        const epochData = {};
        for (let i = 0; i < blockStructure.length; i++) {
            const blockType = blockStructure[i];
            
            // ★★★ 修正点1：練習ブロックをスキップする条件を削除 ★★★
            // if (blockType === 'practice') continue; // ← この行を削除

            const blockKey = `block_${i}_${blockType}`;
            const data = blockData[blockKey];
            if (!data) continue;

            const epochMedians = calculateEpochMedians(data.rts, epochSize);
            epochData[blockKey] = epochMedians;
            const errorRate = ((data.errors + data.misses) / trialsPerBlock) * 100;

            // ★★★ 修正点2：テーブル行からブロックタイプを削除 ★★★
            resultsHTML += `<tr>
                <td>${i + 1}</td>
                <td>${!isNaN(epochMedians[0]) ? epochMedians[0].toFixed(1) : 'N/A'}</td>
                <td>${!isNaN(epochMedians[1]) ? epochMedians[1].toFixed(1) : 'N/A'}</td>
                <td>${!isNaN(epochMedians[2]) ? epochMedians[1].toFixed(1) : 'N/A'}</td>
                <td>${errorRate.toFixed(1)}%</td>
            </tr>`;
        }
        resultsHTML += '</table><br>';
        /*
        resultsHTML += '<h3>学習効果の評価</h3>';
        
        // 解析部分は練習ブロック（ブロック0）を含まないようにキーを調整
        const block1Epochs = epochData['block_1_sequence'];
        const block2Epochs = epochData['block_2_sequence'];
        const block3Epochs = epochData['block_3_random'];
        const block4Epochs = epochData['block_4_sequence'];

        if (block1Epochs && block1Epochs.length > 1) {
            const initialLearning = block1Epochs[0] - block1Epochs[block1Epochs.length - 1];
            if (initialLearning > 0) resultsHTML += `<p><strong>初期学習効果 (ブロック2内):</strong> 反応時間が <strong>${initialLearning.toFixed(1)} ms</strong> 短縮しました。</p>`;
        }
        
        if (block2Epochs && block3Epochs) {
            const lastSequenceEpochMedian = block2Epochs[block2Epochs.length - 1];
            const firstRandomEpochMedian = block3Epochs[0];
            if (lastSequenceEpochMedian != null && firstRandomEpochMedian != null) {
                const interferenceEffect = firstRandomEpochMedian - lastSequenceEpochMedian;
                if (interferenceEffect > 0) {
                    resultsHTML += `<p><strong>干渉効果 (系列→ランダム):</strong> ランダム移行により、反応時間が <strong>${interferenceEffect.toFixed(1)} ms</strong> 遅延。系列学習の証拠です。</p>`;
                }
            }
        }
        
        if (block1Epochs && block4Epochs) {
            const block1Median = median(block1Epochs.filter(v => !isNaN(v)));
            const block4Median = median(block4Epochs.filter(v => !isNaN(v)));
            if (!isNaN(block1Median) && !isNaN(block4Median)) {
                const overallLearning = block1Median - block4Median;
                if (overallLearning > 0) {
                    resultsHTML += `<p><strong>全体学習効果 (ブロック2 vs 5):</strong> 最初の系列ブロックから最後の系列ブロックにかけ、中央値で <strong>${overallLearning.toFixed(1)} ms</strong> 改善しました。</p>`;
                }
            }
        }
        */
        resultsDiv.innerHTML = resultsHTML;
    }
});
