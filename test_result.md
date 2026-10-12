#====================================================================================================
# START - Testing Protocol - DO NOT EDIT OR REMOVE THIS SECTION
#====================================================================================================

# THIS SECTION CONTAINS CRITICAL TESTING INSTRUCTIONS FOR BOTH AGENTS
# BOTH MAIN_AGENT AND TESTING_AGENT MUST PRESERVE THIS ENTIRE BLOCK

# Communication Protocol:
# If the `testing_agent` is available, main agent should delegate all testing tasks to it.
#
# You have access to a file called `test_result.md`. This file contains the complete testing state
# and history, and is the primary means of communication between main and the testing agent.
#
# Main and testing agents must follow this exact format to maintain testing data. 
# The testing data must be entered in yaml format Below is the data structure:
# 
## user_problem_statement: {problem_statement}
## backend:
##   - task: "Task name"
##     implemented: true
##     working: true  # or false or "NA"
##     file: "file_path.py"
##     stuck_count: 0
##     priority: "high"  # or "medium" or "low"
##     needs_retesting: false
##     status_history:
##         -working: true  # or false or "NA"
##         -agent: "main"  # or "testing" or "user"
##         -comment: "Detailed comment about status"
##
## frontend:
##   - task: "Task name"
##     implemented: true
##     working: true  # or false or "NA"
##     file: "file_path.js"
##     stuck_count: 0
##     priority: "high"  # or "medium" or "low"
##     needs_retesting: false
##     status_history:
##         -working: true  # or false or "NA"
##         -agent: "main"  # or "testing" or "user"
##         -comment: "Detailed comment about status"
##
## metadata:
##   created_by: "main_agent"
##   version: "1.0"
##   test_sequence: 0
##   run_ui: false
##
## test_plan:
##   current_focus:
##     - "Task name 1"
##     - "Task name 2"
##   stuck_tasks:
##     - "Task name with persistent issues"
##   test_all: false
##   test_priority: "high_first"  # or "sequential" or "stuck_first"
##
## agent_communication:
##     -agent: "main"  # or "testing" or "user"
##     -message: "Communication message between agents"

# Protocol Guidelines for Main agent
#
# 1. Update Test Result File Before Testing:
#    - Main agent must always update the `test_result.md` file before calling the testing agent
#    - Add implementation details to the status_history
#    - Set `needs_retesting` to true for tasks that need testing
#    - Update the `test_plan` section to guide testing priorities
#    - Add a message to `agent_communication` explaining what you've done
#
# 2. Incorporate User Feedback:
#    - When a user provides feedback that something is or isn't working, add this information to the relevant task's status_history
#    - Update the working status based on user feedback
#    - If a user reports an issue with a task that was marked as working, increment the stuck_count
#    - Whenever user reports issue in the app, if we have testing agent and task_result.md file so find the appropriate task for that and append in status_history of that task to contain the user concern and problem as well 
#
# 3. Track Stuck Tasks:
#    - Monitor which tasks have high stuck_count values or where you are fixing same issue again and again, analyze that when you read task_result.md
#    - For persistent issues, use websearch tool to find solutions
#    - Pay special attention to tasks in the stuck_tasks list
#    - When you fix an issue with a stuck task, don't reset the stuck_count until the testing agent confirms it's working
#
# 4. Provide Context to Testing Agent:
#    - When calling the testing agent, provide clear instructions about:
#      - Which tasks need testing (reference the test_plan)
#      - Any authentication details or configuration needed
#      - Specific test scenarios to focus on
#      - Any known issues or edge cases to verify
#
# 5. Call the testing agent with specific instructions referring to test_result.md
#
# IMPORTANT: Main agent must ALWAYS update test_result.md BEFORE calling the testing agent, as it relies on this file to understand what to test next.

#====================================================================================================
# END - Testing Protocol - DO NOT EDIT OR REMOVE THIS SECTION
#====================================================================================================



#====================================================================================================
# Testing Data - Main Agent and testing sub agent both should log testing data below this section
#====================================================================================================
user_problem_statement: "RayCollab — AI-first creator marketplace. Phase 2: Razorpay payments (escrow-style funding + Route payouts, INR default) wired end-to-end in UI; Phase 3: installable PWA; Dark-first theme; Public AI Studio. Current task: wire Razorpay Checkout/Payout UI (works with empty keys -> graceful 'Payments open soon'), replace Phase-2 placeholder pages with real pages, full UI click-through of the deal lifecycle."

backend:
  - task: "Razorpay payments API (config, collaboration order, verify, webhook, payout-account, payouts, promotions, plans, subscriptions, admin monetization, revenue)"
    implemented: true
    working: "NA"
    file: "backend/routes_payments.py, backend/payments.py"
    stuck_count: 0
    priority: "high"
    needs_retesting: true
    status_history:
      - working: "NA"
        agent: "main"
        comment: "Keys are EMPTY placeholders by design. Order endpoints must return 503 'Payments are awaiting provider setup'. Non-payment endpoints (packages, plans, payout-account save, admin CRUD, revenue) must work."

frontend:
  - task: "PrefsProvider mounted + public header layout + PWA manifest/sw registration"
    implemented: true
    working: "NA"
    file: "frontend/src/App.js, frontend/src/components/layout/PublicLayout.jsx, frontend/public/index.html, frontend/src/index.js"
    stuck_count: 0
    priority: "high"
    needs_retesting: true
    status_history:
      - working: "NA"
        agent: "main"
        comment: "Previous fork never mounted PrefsProvider -> whole app crashed (usePrefs null). Fixed. Theme toggle (data-testid=theme-toggle) should switch data-theme on <html>."
  - task: "Collaboration payment card + PayButton (disabled state when provider not configured)"
    implemented: true
    working: "NA"
    file: "frontend/src/pages/app/Collaborations.jsx, frontend/src/components/PayButton.jsx, frontend/src/lib/razorpay.js"
    stuck_count: 0
    priority: "high"
    needs_retesting: true
    status_history:
      - working: "NA"
        agent: "main"
        comment: "Brand side of an active collaboration sees payment-status-card with fund-collab-btn-disabled ('Payments open soon') while keys are empty."
  - task: "Earnings & payouts page with payout account form"
    implemented: true
    working: "NA"
    file: "frontend/src/pages/app/Insights.jsx"
    stuck_count: 0
    priority: "high"
    needs_retesting: true
    status_history:
      - working: "NA"
        agent: "main"
        comment: "Creator saves payout details (payout-account-form -> payout-account-save-btn) -> summary shows status 'pending' (no provider)."
  - task: "Payments / Promotions / Featured user pages; Admin Payments/Payouts/Revenue/Promotions/Plans/Featured/Commission pages; in-app AI Studio route; public Pricing & Featured"
    implemented: true
    working: "NA"
    file: "frontend/src/pages/app/Payments.jsx, Promotions.jsx, Featured.jsx, AIStudio.jsx, frontend/src/pages/admin/AdminMoney.jsx, AdminCatalog.jsx, frontend/src/pages/public/Info.jsx"
    stuck_count: 0
    priority: "high"
    needs_retesting: true
    status_history:
      - working: "NA"
        agent: "main"
        comment: "Replaced all Phase2Page placeholders with real pages wired to backend."
  - task: "Deal lifecycle UI click-through (invite -> accept -> NCA -> offer -> accept -> collaboration -> submit -> approve -> review)"
    implemented: true
    working: "NA"
    file: "frontend/src/pages/app/Discover.jsx, Invitations.jsx, Negotiations.jsx, Collaborations.jsx, components/cards.jsx"
    stuck_count: 0
    priority: "high"
    needs_retesting: true
    status_history:
      - working: "NA"
        agent: "main"
        comment: "APIs verified in iteration_1; UI never clicked through end-to-end. User explicitly requested this."

metadata:
  created_by: "main_agent"
  version: "2.0"
  test_sequence: 2
  run_ui: true

test_plan:
  current_focus:
    - "Deal lifecycle UI click-through"
    - "Collaboration payment card + PayButton"
    - "Earnings & payouts page with payout account form"
    - "Admin monetization pages"
  stuck_tasks: []
  test_all: false
  test_priority: "high_first"

agent_communication:
  - agent: "main"
    message: "Razorpay keys intentionally empty; all pay buttons must render disabled 'Payments open soon' (testid *-disabled). Use demo accounts from /app/memory/test_credentials.md. Do NOT run admin demo purge."
