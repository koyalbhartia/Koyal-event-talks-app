// BigQuery Release Notes Explorer Client Script

document.addEventListener("DOMContentLoaded", () => {
    // DOM Selectors
    const refreshBtn = document.getElementById("refresh-btn");
    const searchInput = document.getElementById("search-input");
    const clearSearchBtn = document.getElementById("clear-search-btn");
    const sortSelect = document.getElementById("sort-select");
    const notesContainer = document.getElementById("notes-container");
    const loadingSpinner = document.getElementById("loading-spinner");
    const errorBanner = document.getElementById("error-banner");
    const errorMessage = document.getElementById("error-message");
    const retryBtn = document.getElementById("retry-btn");
    const emptyState = document.getElementById("empty-state");
    const resetFiltersBtn = document.getElementById("reset-filters-btn");
    
    // Stats / Category Filter Buttons
    const statCards = document.querySelectorAll(".stat-card");
    const countAll = document.getElementById("count-all");
    const countFeature = document.getElementById("count-feature");
    const countIssue = document.getElementById("count-issue");
    const countAnnouncement = document.getElementById("count-announcement");
    
    // Floating Selection Tooltip
    const floatingTweetBtn = document.getElementById("floating-tweet-btn");
    
    // Modal Selectors
    const tweetModal = document.getElementById("tweet-modal");
    const tweetTextarea = document.getElementById("tweet-textarea");
    const closeModalBtn = document.getElementById("close-modal-btn");
    const copyTweetBtn = document.getElementById("copy-tweet-btn");
    const publishTweetBtn = document.getElementById("publish-tweet-btn");
    const tweetPreviewText = document.getElementById("tweet-preview-text");
    const tweetPreviewCard = document.getElementById("tweet-preview-card");
    const charCountText = document.getElementById("char-count-text");
    const progressRingCircle = document.querySelector(".progress-ring__circle");
    const hashtagChips = document.querySelectorAll(".tag-chip");

    // Local Memory State
    let allNotes = [];
    let currentFilter = "all";
    let searchQuery = "";
    let sortOrder = "newest";
    let highlightedText = "";
    let highlightedCardLink = "";
    let highlightedCardDate = "";

    // SVG Circular Progress Settings
    const circleRadius = progressRingCircle.r.baseVal.value;
    const circumference = circleRadius * 2 * Math.PI;
    progressRingCircle.style.strokeDasharray = `${circumference} ${circumference}`;
    progressRingCircle.style.strokeDashoffset = circumference;

    // Initialize the app
    init();

    function init() {
        fetchNotes();
        setupEventListeners();
    }

    // Event Listeners setup
    function setupEventListeners() {
        // Refresh feed action
        refreshBtn.addEventListener("click", fetchNotes);
        retryBtn.addEventListener("click", fetchNotes);

        // Filter chips (stat cards) click events
        statCards.forEach(card => {
            card.addEventListener("click", () => {
                statCards.forEach(c => c.classList.remove("active"));
                card.classList.add("active");
                currentFilter = card.dataset.filter;
                applyFiltersAndRender();
            });
            card.addEventListener("keydown", (e) => {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    card.click();
                }
            });
        });

        // Search inputs
        searchInput.addEventListener("input", (e) => {
            searchQuery = e.target.value.toLowerCase().trim();
            clearSearchBtn.style.display = searchQuery ? "block" : "none";
            applyFiltersAndRender();
        });

        clearSearchBtn.addEventListener("click", () => {
            searchInput.value = "";
            searchQuery = "";
            clearSearchBtn.style.display = "none";
            applyFiltersAndRender();
            searchInput.focus();
        });

        // Sorting
        sortSelect.addEventListener("change", (e) => {
            sortOrder = e.target.value;
            applyFiltersAndRender();
        });

        // Reset empty state buttons
        resetFiltersBtn.addEventListener("click", () => {
            searchInput.value = "";
            searchQuery = "";
            clearSearchBtn.style.display = "none";
            currentFilter = "all";
            statCards.forEach(c => {
                c.classList.remove("active");
                if (c.dataset.filter === "all") c.classList.add("active");
            });
            applyFiltersAndRender();
        });

        // Text selection floating button trigger
        document.addEventListener("mouseup", handleTextSelection);
        document.addEventListener("selectionchange", handleSelectionChange);
        
        floatingTweetBtn.addEventListener("click", () => {
            openTweetComposer(highlightedText, highlightedCardLink, highlightedCardDate);
            floatingTweetBtn.style.display = "none";
        });

        // Modal triggers
        closeModalBtn.addEventListener("click", closeTweetModal);
        tweetModal.addEventListener("click", (e) => {
            if (e.target === tweetModal) closeTweetModal();
        });

        // Live typing logic in composer
        tweetTextarea.addEventListener("input", () => {
            updateTweetPreview();
        });

        // Hashtag quick toggles
        hashtagChips.forEach(chip => {
            chip.addEventListener("click", () => {
                chip.classList.toggle("active");
                updateTweetFromSelectedHashtags();
            });
        });

        // Clipboard Copy Action
        copyTweetBtn.addEventListener("click", () => {
            const textToCopy = tweetTextarea.value;
            navigator.clipboard.writeText(textToCopy)
                .then(() => {
                    const originalHTML = copyTweetBtn.innerHTML;
                    copyTweetBtn.innerHTML = `<i data-lucide="check" style="stroke: #38ef7d;"></i><span style="color: #38ef7d;">Copied!</span>`;
                    lucide.createIcons();
                    setTimeout(() => {
                        copyTweetBtn.innerHTML = originalHTML;
                        lucide.createIcons();
                    }, 2000);
                })
                .catch(err => {
                    console.error("Failed to copy text: ", err);
                    alert("Could not copy text automatically. Please select the text inside the composer and copy manually.");
                });
        });
    }

    // API Call: Fetch Release Notes
    function fetchNotes() {
        refreshBtn.classList.add("refreshing");
        refreshBtn.disabled = true;
        
        loadingSpinner.style.display = "flex";
        errorBanner.style.display = "none";
        emptyState.style.display = "none";
        notesContainer.style.display = "none";

        fetch("/api/release-notes")
            .then(res => res.json())
            .then(payload => {
                if (payload.status === "success") {
                    allNotes = payload.data;
                    updateStatsCounters();
                    applyFiltersAndRender();
                } else {
                    showError(payload.message || "An error occurred while loading release notes.");
                }
            })
            .catch(err => {
                console.error("Fetch Error:", err);
                showError("Could not connect to the server. Check your backend status and connection.");
            })
            .finally(() => {
                refreshBtn.classList.remove("refreshing");
                refreshBtn.disabled = false;
            });
    }

    // Display error view
    function showError(msg) {
        loadingSpinner.style.display = "none";
        notesContainer.style.display = "none";
        emptyState.style.display = "none";
        
        errorBanner.style.display = "flex";
        errorMessage.textContent = msg;
    }

    // Statistics counts calculations
    function updateStatsCounters() {
        if (!allNotes || allNotes.length === 0) return;
        
        countAll.textContent = allNotes.length;
        
        const featureCount = allNotes.filter(n => n.type === "Feature").length;
        countFeature.textContent = featureCount;
        
        const issueCount = allNotes.filter(n => n.type === "Issue").length;
        countIssue.textContent = issueCount;
        
        const announcementCount = allNotes.filter(n => n.type === "Announcement").length;
        countAnnouncement.textContent = announcementCount;
    }

    // Filter and Sort controller
    function applyFiltersAndRender() {
        let filtered = [...allNotes];

        // 1. Apply category filter
        if (currentFilter !== "all") {
            filtered = filtered.filter(n => n.type === currentFilter);
        }

        // 2. Apply search filter
        if (searchQuery) {
            filtered = filtered.filter(n => 
                n.content_text.toLowerCase().includes(searchQuery) ||
                n.date.toLowerCase().includes(searchQuery) ||
                n.type.toLowerCase().includes(searchQuery)
            );
        }

        // 3. Apply sorting
        filtered.sort((a, b) => {
            const dateA = new Date(a.updated_raw || a.date);
            const dateB = new Date(b.updated_raw || b.date);
            if (sortOrder === "newest") {
                return dateB - dateA;
            } else {
                return dateA - dateB;
            }
        });

        // 4. Render notes
        renderNotes(filtered);
    }

    // Renders the feed grid
    function renderNotes(notes) {
        loadingSpinner.style.display = "none";
        
        if (notes.length === 0) {
            notesContainer.style.display = "none";
            emptyState.style.display = "flex";
            return;
        }

        emptyState.style.display = "none";
        notesContainer.style.display = "grid";
        notesContainer.innerHTML = "";

        notes.forEach((note, index) => {
            const card = document.createElement("article");
            card.className = `note-card ${note.type}`;
            card.dataset.id = note.id;
            card.dataset.link = note.link;
            card.dataset.date = note.date;
            
            // Animation staggered entrance
            card.style.animationDelay = `${Math.min(index * 40, 600)}ms`;

            // Choose appropriate icon for category
            let typeIcon = "info";
            let badgeClass = "badge-update";
            
            if (note.type === "Feature") {
                typeIcon = "sparkles";
                badgeClass = "badge-feature";
            } else if (note.type === "Issue") {
                typeIcon = "alert-circle";
                badgeClass = "badge-issue";
            } else if (note.type === "Announcement") {
                typeIcon = "megaphone";
                badgeClass = "badge-announcement";
            }

            card.innerHTML = `
                <div class="note-header">
                    <div class="note-badge-wrapper">
                        <span class="note-badge ${badgeClass}">
                            <i data-lucide="${typeIcon}"></i>
                            ${note.type}
                        </span>
                    </div>
                    <span class="note-date">
                        <i data-lucide="calendar"></i>
                        ${note.date}
                    </span>
                </div>
                <div class="note-content">
                    ${note.content_html}
                </div>
                <div class="note-footer">
                    ${note.link ? `
                    <a href="${note.link}" target="_blank" rel="noopener noreferrer" class="card-link">
                        <span>Original notes</span>
                        <i data-lucide="external-link"></i>
                    </a>` : '<div></div>'}
                    <div class="card-actions">
                        <button class="action-btn btn-tweet-card" title="Tweet this update">
                            <i data-lucide="twitter"></i> Tweet Update
                        </button>
                    </div>
                </div>
            `;

            // Wire individual card button events
            const tweetBtn = card.querySelector(".btn-tweet-card");
            tweetBtn.addEventListener("click", () => {
                openTweetComposer(note.content_text, note.link, note.date, note.type);
            });

            notesContainer.appendChild(card);
        });

        // Re-hydrate dynamically loaded Lucide Icons
        lucide.createIcons();
    }

    // Text selection detection to support floating tweet action
    function handleTextSelection(e) {
        // Delay selection reading slightly so double clicks and range finishes
        setTimeout(() => {
            const selection = window.getSelection();
            const selectedText = selection.toString().trim();
            
            // If the select contains text
            if (selectedText.length > 0) {
                // Ensure selection is inside a note-content node
                let container = selection.getRangeAt(0).commonAncestorContainer;
                if (container.nodeType === 3) container = container.parentNode;
                
                const contentNode = container.closest(".note-content");
                if (contentNode) {
                    const card = contentNode.closest(".note-card");
                    
                    highlightedText = selectedText;
                    highlightedCardLink = card ? card.dataset.link : "";
                    highlightedCardDate = card ? card.dataset.date : "";
                    
                    // Retrieve coordinate details of range boundary box
                    const range = selection.getRangeAt(0);
                    const rect = range.getBoundingClientRect();
                    
                    floatingTweetBtn.style.top = `${rect.top + window.scrollY - 48}px`;
                    floatingTweetBtn.style.left = `${rect.left + window.scrollX + (rect.width / 2) - 70}px`;
                    floatingTweetBtn.style.display = "inline-flex";
                    return;
                }
            }
            // If not satisfied or clicked away
            if (e.target !== floatingTweetBtn && !floatingTweetBtn.contains(e.target)) {
                floatingTweetBtn.style.display = "none";
            }
        }, 10);
    }

    // Hide float tooltip immediately when selection is cancelled
    function handleSelectionChange() {
        const selection = window.getSelection();
        if (selection.isCollapsed) {
            // Avoid hiding instantly while clicking the button itself
            setTimeout(() => {
                if (document.activeElement !== floatingTweetBtn) {
                    floatingTweetBtn.style.display = "none";
                }
            }, 50);
        }
    }

    // Open Custom Tweet Composer Modal
    function openTweetComposer(textBody, url, date, type = "Update") {
        // Reset chips to default active states
        hashtagChips.forEach(chip => {
            if (chip.dataset.hashtag === "#BigQuery" || chip.dataset.hashtag === "#GoogleCloud") {
                chip.classList.add("active");
            } else {
                chip.classList.remove("active");
            }
        });

        // 1. Build initial tweet content
        // Clean textBody (limit to ~150 chars in initialization to fit inside 280 X limit with links and tags)
        let cleanText = textBody.replace(/\s+/g, " ");
        let headerText = `BigQuery [${date}] ${type}: `;
        let footerText = `\n\nNotes: ${url}`;
        
        // Count limits: 280 - headerText.length - footerText.length - ~25 (for active tags)
        let availableChars = 280 - headerText.length - footerText.length - 28; // buffer for hashtags
        
        if (cleanText.length > availableChars) {
            cleanText = cleanText.substring(0, availableChars - 3) + "...";
        }
        
        const initialTweetText = `${headerText}"${cleanText}"${footerText}`;
        tweetTextarea.value = initialTweetText;
        
        // Update URL card info in preview
        if (url) {
            tweetPreviewCard.style.display = "block";
            tweetPreviewCard.querySelector(".card-domain").textContent = new URL(url).hostname;
            tweetPreviewCard.querySelector(".card-title").textContent = `BigQuery Release notes (${date})`;
        } else {
            tweetPreviewCard.style.display = "none";
        }
        
        // Show modal and update counts
        tweetModal.style.display = "flex";
        tweetTextarea.focus();
        updateTweetPreview();
        
        // Block page scrolling
        document.body.style.overflow = "hidden";
    }

    // Close Modal View
    function closeTweetModal() {
        tweetModal.style.display = "none";
        document.body.style.overflow = "auto";
    }

    // Update Live preview pane and circle counter limits
    function updateTweetPreview() {
        const textValue = tweetTextarea.value;
        const textLength = textValue.length;
        
        // Mirror text to live social preview pane
        tweetPreviewText.textContent = textValue;
        
        // Update live counter text
        charCountText.textContent = 280 - textLength;
        
        // SVG Ring Calculations
        const progress = Math.min(textLength / 280, 1);
        const offset = circumference - (progress * circumference);
        progressRingCircle.style.strokeDashoffset = offset;
        
        // Ring Colors based on length
        if (textLength >= 280) {
            progressRingCircle.setAttribute("stroke", "#ff5e62"); // Red warning
            charCountText.style.color = "#ff5e62";
        } else if (textLength >= 250) {
            progressRingCircle.setAttribute("stroke", "#ffd07f"); // Yellow warning
            charCountText.style.color = "#ffd07f";
        } else {
            progressRingCircle.setAttribute("stroke", "#00f2fe"); // Safe Cyan
            charCountText.style.color = "var(--text-muted)";
        }

        // Disable tweet button if empty or over limits
        if (textLength === 0 || textLength > 280) {
            publishTweetBtn.classList.add("disabled");
            publishTweetBtn.style.pointerEvents = "none";
            publishTweetBtn.style.opacity = "0.5";
        } else {
            publishTweetBtn.classList.remove("disabled");
            publishTweetBtn.style.pointerEvents = "auto";
            publishTweetBtn.style.opacity = "1";
            
            // Build dynamic Twitter share link href
            const encodedText = encodeURIComponent(textValue);
            publishTweetBtn.href = `https://twitter.com/intent/tweet?text=${encodedText}`;
        }
    }

    // Quick tags appending logic
    function updateTweetFromSelectedHashtags() {
        let text = tweetTextarea.value;
        
        // Extract active tags
        const activeHashtags = [];
        hashtagChips.forEach(chip => {
            if (chip.classList.contains("active")) {
                activeHashtags.push(chip.dataset.hashtag);
            }
        });

        // Find existing hashtags in text to modify
        const hashtagRegex = /#\w+/g;
        const existingTags = text.match(hashtagRegex) || [];
        
        // Strip out any existing chips tags
        const possibleTags = Array.from(hashtagChips).map(c => c.dataset.hashtag);
        
        // Remove existing tags if they are in the chip list
        possibleTags.forEach(tag => {
            text = text.replace(new RegExp(`\\s*${tag}`, 'g'), "");
        });
        
        // Re-append active tags to the bottom of the tweet text, before the notes url
        const notesIndex = text.indexOf("\n\nNotes:");
        if (notesIndex !== -1) {
            const bodyPart = text.substring(0, notesIndex).trim();
            const urlPart = text.substring(notesIndex);
            
            const tagsString = activeHashtags.length > 0 ? " " + activeHashtags.join(" ") : "";
            tweetTextarea.value = `${bodyPart}${tagsString}${urlPart}`;
        } else {
            const tagsString = activeHashtags.length > 0 ? "\n\n" + activeHashtags.join(" ") : "";
            tweetTextarea.value = text.trim() + tagsString;
        }
        
        updateTweetPreview();
    }
});
