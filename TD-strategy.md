# TD Strategy

## Purpose and scope

This document describes how the team identifies, evaluates, tracks and reduces technical debt in Mountain Hut. It covers both issues reported by an automated analysis performed via SonarQube and structural problems identified during code reviews and development.

The purpose of this document is to make technical debt decisions explicit and balance maintenance work with the delivery of new functionality.

## Code quality checks during the sprint

During the previous sprint, we refactored several parts of the project to improve code organization, readability and maintainability. This work represented an initial step in reducing technical debt and established a foundation for the improvements we made for this sprint.

During this sprint, we integrated automated code quality checks into our GitHub Actions pipeline.

The pipeline builds the backend and the frontend, runs the backend tests with coverage and submits the project to SonarQube Cloud for static analysis. SonarQube provides information and metrics concerning maintainability, reliability, security, duplication and coverage.

SonarQube Cloud statically analyzes both frontend and backend code, while coverage is measured only for the backend application code. As configured in the `sonar-project.properties` file, backend tests are treated as test code, while files matching `**/*.config.*` and generated reports are excluded from source analysis and coverage calculation.

The pipeline runs when pull requests are opened and updated, and on pushes to the main and staging branches. During pull request reviews, authors and reviewers examine the analysis results. Identified issues are either resolved within the pull request or recorded as TD issues for prioritization during the next sprint planning.

Automated analysis is complemented by manual reviews of responsibilities, coupling and change propagation. Problems such as God Classes and Shotgun Surgery are assessed through code review (mainly during Pull Request reviews).

We use the Sonar way Quality Gate as a reference during code reviews, rather than as a mandatory merge requirement. Its thresholds apply to new code, so percentages reported for a PR may differ from the overall project metrics.

When a condition fails, authors and reviewers examine the affected code and decide whether to fix the problem within the PR or record it as technical debt, explaining the reason and postponing it.

The metrics used by the Sonar way Quality Gate can be summarized as follows:

| Metric                     | Required value |
| -------------------------- | -------------- |
| Reliability                | Rating A       |
| Maintainability            | Rating A       |
| Security                   | Rating A       |
| Security Hotspots Reviewed | 100%           |
| Coverage                   | >= 80%         |
| Duplicated lines           | <= 3%          |

## Technical Debt tracking

For each TD issue, we record whether it will be fixed, postponed or has already been resolved. If we decide to postpone it, we explain the reason in the issue description and indicate when it should be reviewed again (issue tag with the sprint number).

No dedicated technical debt issues have been created yet. Future technical debt items requiring follow-up will be recorded as GitHub issues using the naming convention `TD - level - area - name`.

Each issue will describe the affected code, the problem and its consequences. We will define its priority, estimated effort and acceptance criteria, using relevant SonarQube findings as supporting information.

If we consider a SonarQube finding a false positive, the finding is marked accordingly in SonarQube and a comment explains why it does not represent an actual problem. A valid issue that we decide to postpone remains tracked as Technical Debt.

## Prioritization criteria

We prioritize technical debt according to its impact on security and correctness, its effect on planned development, the frequency with which the affected code changes and the estimated repayment effort.

SonarQube provides severity information and estimated remediation effort. We must evaluate the actual implementation and validation effort. Small improvements may be addressed immediately when they are identified during pull requests.

## Repayment workflow and responsibilities

During sprint planning, we review the technical debt backlog and select items according to their priority, estimated effort and impact on planned development. Selected items become part of the sprint backlog, ordered by descending priority, and are assigned to one or more team members.

The assignees implement the improvements and provide the relevant validation. Reviewers assess whether the change solves the documented problem and preserves application behavior.

Small and localized improvements may be resolved within the pull request that introduces or exposes the problem, especially when the issue affects maintainability, reliability or security.
A technical debt issue is closed once its acceptance criteria are satisfied, relevant automated checks pass and the pull request is approved and merged.

## Definition of Done and Strategy review

A technical debt task is considered complete when:

- Its acceptance criteria have been met
- The project builds successfully
- Automated tests pass
- Relevant end-to-end checks have been completed
- Affected documentation has been updated, where necessary
- Code has been reviewed and the PR approved and merged
- Any remaining debt identified during the work has been recorded

During the retrospective, we review the Technical Debt Tasks completed or postponed during the sprint and discuss whether to adjust our priorities or working practices.
