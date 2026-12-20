# TEMPLATE FOR RETROSPECTIVE (Team 10)

The retrospective should include _at least_ the following
sections:

- [process measures](#process-measures)
- [quality measures](#quality-measures)
- [general assessment](#assessment)

## PROCESS MEASURES

### Macro statistics

- Number of stories committed vs done : 4 vs 4
- Total points committed vs done : 27 vs 27
- Nr of hours planned vs spent (as a team) : 66h00m vs 63h45m 

**Remember** a story is done ONLY if it fits the Definition of Done:

- Unit Tests passing
- Code review completed
- Code present on VCS
- End-to-End tests performed
- Related documentation in recorded

### Detailed statistics

| Story | # Tasks | Points | Hours est. | Hours actual |
| ----- | ------- | ------ | ---------- | ------------ |
| _#0_  | 11      | -      | 25h00m     | 22h45m       |
| #7    | 9       | 3      | 13h30m     | 15h00m       |
| #8    | 6       | 3      | 3h00m      | 2h40m        | 
| #9    | 6       | 13     | 11h00m     | 10h20m       |
| #10   | 6       | 8      | 13h30m     | 13h00m       |

- Hours per task <span style="color:red">per person</span> (average, standard deviation)

| Member                     | Spent Time | #Tasks |  AVG  | StDev |
| :------------------------- | :--------: | :----: | :---: | :---: |
| Alexandru Marian Cojocariu |    16h     |   13   | 1.23h | 1.11h |
| Cristiano Berardo          |   15.33h   |   15   | 1.02h | 1.04h |
| Germana Liseo              |    16h     |   10   | 1.60h | 1.55h |
| Isabella Ilaria Favero     |   16.42h   |   19   | 0.86h | 0.99h |
| Jun Ran Mao                |     0h     |   0    |  0h   |  0h   |

|                            |  AVG  |  std  |
| :------------------------- | :---: | :---: |
| **Total group spent time** | 1.12h | 1.17h |

- Total task estimation error ratio: sum of total hours estimation / sum of total hours spent -1
  $$\frac{\sum_i estimation_{task_i}}{\sum_i spent_{task_i}} - 1 = \frac{66.0}{63.75} - 1= 0.035$$

## QUALITY MEASURES


- Unit testing:
  - Total hours estimated: 2h
  - Total hours spent: 1h15m
  - Nr of automated unit test cases: 96
- Integration testing:
  - Total hours estimated: 2h
  - Total hours spent: 1h15m
- E2E testing:
  - Total hours estimated: 3h
  - Total hours spent: 2h
- Code review:
  - Total hours estimated: 8h30m
  - Total hours spent: 7h05m
- Technical Debt management:
  - Strategy adopted: Automated SonarQube Cloud CI checks (Quality Gate) combined with checks before merging branches. So issues are fixed immediately, so final adjustments were not a big issue to solve at all.
  - Total hours estimated: 2h
  - Total hours spent: 1h30m  
  
## ASSESSMENT

- What caused your errors in estimation (if any)?

  In general, during this sprint, the estimated time and the actual time spent did not differ significantly. So, the estimation errors stem from the fact that some tasks turned out to be slightly easier than expected, while others proved slightly more difficult.

  In this sprint, frontend development proved more challenging, which often contributed to estimation errors.

- What lessons did you learn (both positive and negative) in this sprint?

  - **Positive**: We have realized how important it is to estimate tasks and to be generous with those estimates. We have also realized how important is constant group interaction for a better problem solving.

  - **Negative**: It's better to not underestimate frontend because bugs and errors can extend the time required to complete it.

- Which improvement goals set in the previous retrospective were you able to achieve?

  - We have learned to review existing work before getting down to business.
  - We applied TD-strategy in a consistent way, so we don't need to create large tasks for TD resolution.

- Which ones you were not able to achieve? Why?

  We were able to achieve all the goals we set in the previous retrospective.

- One thing you are proud of as a Team!!

  - We are proud of the quality of the code that we were able to reach, respecting the technical debt strategy that we had defined in the previous sprint. 