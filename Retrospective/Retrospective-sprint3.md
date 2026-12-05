# TEMPLATE FOR RETROSPECTIVE (Team 10)

The retrospective should include _at least_ the following
sections:

- [process measures](#process-measures)
- [quality measures](#quality-measures)
- [general assessment](#assessment)

## PROCESS MEASURES

### Macro statistics

- Number of stories committed vs done : 2 vs 2
- Total points committed vs done : 8 vs 8
- Nr of hours planned vs spent (as a team) : 66h30 vs

**Remember** a story is done ONLY if it fits the Definition of Done:

- Unit Tests passing
- Code review completed
- Code present on VCS
- End-to-End tests performed
- Related documentation in recorded

### Detailed statistics

| Story | # Tasks | Points | Hours est. | Hours actual |
| ----- | ------- | ------ | ---------- | ------------ |
| _#0_  | 16      | -      | 47h30m     |              |
| #5    | 8       | 3      | 9h30m      |              |
| #6    | 5       | 5      | 9h30m      |              |

> place technical tasks corresponding to story `#0` and leave out story points (not applicable in this case)

- Hours per task <span style="color:red">per person</span> (average, standard deviation)
- Total task estimation error ratio: sum of total hours estimation / sum of total hours spent -1

## QUALITY MEASURES

- Unit Testing:
  - Total hours estimated
  - Total hours spent
  - Nr of automated unit test cases
  - Coverage (if available)
- Integration testing:
  - Total hours estimated
  - Total hours spent
- E2E testing:
  - Total hours estimated
  - Total hours spent
- Code review:
  - Total hours estimated
  - Total hours spent
- Technical Debt management:
  - Strategy adopted (summary)
  - Total hours estimated estimated at sprint planning
  - Total hours spent

## ASSESSMENT

- What caused your errors in estimation (if any)?
  Overall, we overestimated the effort required for the sprint. Some estimates accounted for multiple team members working on the same task (e.g., TD strategy document writing), resulting in a higher planned effort than the time actually spent.

We also overestimated specific activities, such as deploying the new database, because the necessary preparation had already been completed during the previous sprint.

Moreover, the technical debt task concerning SonarQube integration into the GitHub workflow took longer than expected.

- What lessons did you learn (both positive and negative) in this sprint?

  - **Positive**: Work completed during previous sprints reduced the effort needed for some activities, such as deploying the new database. We learned that reviewing what is already available before planning can produce more accurate estimates

  - **Negative**: We
    underestimated the effort required to integrate SonarQube into our CI workflow. We learned that infrastructure tasks should be broken down into smaller steps, including configuration, troubleshooting and validation

- Which improvement goals set in the previous retrospective were you able to achieve?

  - Inproved out GitHub workflow
  - All the team maintained a pace of roughly 8 hours per week per member
  - Better usage of AI

- Which ones you were not able to achieve? Why?

We were able to achieve all the goals we set in the previous retrospective.

- Improvement goals for the next sprint and how to achieve them (technical tasks, team coordination, etc.)

  - We need to review existing work before estimating and assess shared tasks more carefully
  - Apply our technical debt strategy consistently: review SonarQube findings during pull requests and create a tracked TD issue for each valid problem that we decide to postpone (as specified in the `TD-strategy.md` file)

- One thing you are proud of as a Team!!

We are proud of completing both committed user stories despite having one team member unavailable, while maintaining code quality and consistency across the project.
