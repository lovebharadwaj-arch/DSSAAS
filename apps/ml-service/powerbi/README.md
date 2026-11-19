# DSSAAS Power BI module

The module operates on tabular records and existing organization datasets selected by the React application.
It provides inspection, profiling, filtering, grouping, sorting, cleaning, aggregation, visualization data,
calculated columns, common DAX-inspired measures, exports, and dashboard configuration APIs.

## Supported DAX-inspired functions

- Aggregations: SUM, AVERAGE, AVG, MIN, MAX, COUNT, COUNTA, DISTINCTCOUNT
- Logic: IF, AND, OR, COALESCE
- Arithmetic expressions with column references and numeric literals
- Time: YEAR, MONTH, DATE, DATEDIFF for date filtering calculations
- Calculations: Running total, moving average, percentage change, year/month-over-year comparisons

## Not currently supported

- FILTER/ALL/ALLEXCEPT/RELATED/RELATEDTABLE and semantic table context
- CALCULATE/VAR/EVALUATE and full query context transition
- Bidirectional relationships and multi-table DAX model metadata
- Time intelligence requiring Power Query calendars (TOTALYTD/TOTALMTD/TOTALQTD/PREVIOUSMONTH)
- Visual-level security and DAX epsilon behavior

Multi-tenancy and membership authorization remain enforced by the Express API and existing dataset routes.
