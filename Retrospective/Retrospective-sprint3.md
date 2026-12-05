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
- Nr of hours planned vs spent (as a team) : 66h30m vs 63h30m

**Remember** a story is done ONLY if it fits the Definition of Done:

- Unit Tests passing
- Code review completed
- Code present on VCS
- End-to-End tests performed
- Related documentation in recorded

### Detailed statistics

| Story | # Tasks | Points | Hours est. | Hours actual |
| ----- | ------- | ------ | ---------- | ------------ |
| _#0_  | 16      | -      | 47h30m     | 43h00m       |
| #5    | 8       | 3      | 9h30m      | 8h10m        |
| #6    | 5       | 5      | 9h30m      | 12h20m       |

- Hours per task <span style="color:red">per person</span> (average, standard deviation)

| Member                     | Spent Time | #Tasks |  AVG  | StDev |
| :------------------------- | :--------: | :----: | :---: | :---: |
| Alexandru Marian Cojocariu |   16.5h    |   13   | 1.27h | 1.46h |
| Cristiano Berardo          |    16h     |   11   | 1.44h | 1.67h |
| Germana Liseo              |   15.25h   |   10   | 1.53h | 0.88h |
| Isabella Ilaria Favero     |   15.75h   |   14   | 0.12h | 0.95h |
| Jun Ran Mao                |     0h     |   0    |  0h   |  0h   |

|                            |  AVG  |  std  |
| :------------------------- | :---: | :---: |
| **Total group spent time** | 1.32h | 1.29h |

- Total task estimation error ratio: sum of total hours estimation / sum of total hours spent -1
  $$\frac{\sum_i estimation_{task_i}}{\sum_i spent_{task_i}} - 1 = \frac{66.5}{63.5} - 1= 0.05$$

## QUALITY MEASURES

- Unit Testing:
  - Total hours estimated: 2h
  - Total hours spent: 2h30m
  - Nr of automated unit test cases: 222
  - Coverage (if available): 90.5%
- Integration testing:
  - Total hours estimated: 2h
  - Total hours spent: 1h30m
- E2E testing:
  - Total hours estimated: 2h
  - Total hours spent: 1h
- Code review:
  - Total hours estimated: 12h
  - Total hours spent: 7h30m
- Technical Debt management:
  - Strategy adopted: Automated SonarQube Cloud CI checks (Quality Gate) combined with manual PR reviews; issues are fixed immediately or tracked as prioritized GitHub TD issues.
  - Total hours estimated estimated at sprint planning: 10h
  - Total hours spent: 12h25m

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
