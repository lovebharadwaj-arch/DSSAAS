from powerbi.service import PowerBIService


class Request:
    pass


def test_inspect_and_profile():
    rows = [{"Region": "North", "Revenue": 100}, {"Region": "South", "Revenue": 200}]
    inspection = PowerBIService.inspect(rows)
    profile = PowerBIService.profile(rows)
    assert inspection["row_count"] == 2
    assert {column["name"] for column in inspection["columns"]} == {"Region", "Revenue"}
    assert profile["columns"]["Revenue"]["mean"] == 150


def test_transform_removes_duplicates_and_converts_types():
    request = Request()
    request.rows = [{"id": "1", "value": "10"}, {"id": "1", "value": "10"}, {"id": "2", "value": "bad"}]
    request.remove_duplicates = ["id"]
    request.drop_columns = []
    request.fill_missing = {}
    request.type_conversions = {"value": "number"}
    result = PowerBIService.transform(request)
    assert result["row_count"] == 2
    assert isinstance(result["rows"][1]["value"], (int, float)) or result["rows"][1]["value"] is None


def test_visual_groups_real_rows():
    request = Request()
    request.rows = [{"Region": "North", "Revenue": 100}, {"Region": "North", "Revenue": 50}, {"Region": "South", "Revenue": 200}]
    request.category = "Region"
    request.value = "Revenue"
    request.chart_type = "bar"
    request.limit = 100
    result = PowerBIService.visual(request)
    north = next(item for item in result["data"] if item["label"] == "North")
    assert north["value"] == 150
