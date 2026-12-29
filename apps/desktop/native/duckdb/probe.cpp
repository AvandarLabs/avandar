#include "duckdb.hpp"

#include <chrono>
#include <cmath>
#include <cstdint>
#include <cstdlib>
#include <cstring>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <map>
#include <sstream>
#include <string>
#include <vector>

namespace {

using Clock = std::chrono::steady_clock;

double elapsed_ms(Clock::time_point start, Clock::time_point end) {
  return std::chrono::duration<double, std::milli>(end - start).count();
}

std::string json_escape(const std::string &input) {
  std::ostringstream out;
  out << '"';
  for (unsigned char ch : input) {
    switch (ch) {
      case '"':
        out << "\\\"";
        break;
      case '\\':
        out << "\\\\";
        break;
      case '\b':
        out << "\\b";
        break;
      case '\f':
        out << "\\f";
        break;
      case '\n':
        out << "\\n";
        break;
      case '\r':
        out << "\\r";
        break;
      case '\t':
        out << "\\t";
        break;
      default:
        if (ch < 0x20) {
          out << "\\u" << std::hex << std::setw(4) << std::setfill('0')
              << static_cast<int>(ch) << std::dec;
        } else {
          out << static_cast<char>(ch);
        }
        break;
    }
  }
  out << '"';
  return out.str();
}

std::string json_double(double value) {
  if (!std::isfinite(value)) {
    return "null";
  }
  std::ostringstream out;
  out << std::setprecision(17) << value;
  return out.str();
}

std::string trim(const std::string &value) {
  const auto first = value.find_first_not_of(" \t\r\n");
  if (first == std::string::npos) {
    return "";
  }
  const auto last = value.find_last_not_of(" \t\r\n");
  return value.substr(first, last - first + 1);
}

std::string replace_all(std::string text, const std::string &from,
                        const std::string &to) {
  size_t pos = 0;
  while ((pos = text.find(from, pos)) != std::string::npos) {
    text.replace(pos, from.length(), to);
    pos += to.length();
  }
  return text;
}

bool parse_sql_file(const std::string &sql_path,
                    std::map<std::string, std::string> &queries,
                    std::string &error_out) {
  std::ifstream input(sql_path);
  if (!input.is_open()) {
    error_out = "Unable to open SQL workload file";
    return false;
  }

  const std::string marker = "-- @query ";
  std::string current_name;
  std::ostringstream current_body;
  std::string line;

  auto flush = [&]() {
    if (!current_name.empty()) {
      queries[current_name] = trim(current_body.str());
      current_body.str("");
      current_body.clear();
    }
  };

  while (std::getline(input, line)) {
    if (line.rfind(marker, 0) == 0) {
      flush();
      current_name = trim(line.substr(marker.size()));
    } else if (!current_name.empty()) {
      current_body << line << "\n";
    }
  }
  flush();

  const std::vector<std::string> required = {
      "create_parquet_fixture",
      "load_parquet_fixture",
      "json_extract_rows",
      "month_counts_ny",
      "transform_point",
      "transform_projected_crs",
      "polygon_intersects",
      "buffer_area",
      "proj_metadata",
      "loaded_extensions",
  };
  for (const auto &name : required) {
    auto it = queries.find(name);
    if (it == queries.end() || it->second.empty()) {
      error_out = "Missing required SQL query block: " + name;
      return false;
    }
  }
  return true;
}

std::string classify_denial_reason(const std::string &error) {
  if (error.find("disabled through a compile time flag") != std::string::npos) {
    return "compile_time_disabled";
  }
  if (error.find("configuration has been locked") != std::string::npos) {
    return "configuration_locked";
  }
  if (error.find("file system operations are disabled by configuration") !=
          std::string::npos ||
      error.find("disabled through configuration") != std::string::npos) {
    return "external_access_disabled";
  }
  return "other_error";
}

struct DenialResult {
  bool denied = false;
  std::string reason_code = "not_tested";
};

DenialResult assert_query_denied(duckdb::Connection &con,
                                 const std::string &sql) {
  auto res = con.Query(sql);
  DenialResult outcome;
  if (res->HasError()) {
    outcome.denied = true;
    outcome.reason_code = classify_denial_reason(res->GetError());
  } else {
    outcome.denied = false;
    outcome.reason_code = "not_denied";
  }
  return outcome;
}

std::string json_denial(const DenialResult &result) {
  std::ostringstream out;
  out << "{\"denied\": " << (result.denied ? "true" : "false")
      << ", \"reasonCode\": " << json_escape(result.reason_code) << "}";
  return out.str();
}

duckdb::unique_ptr<duckdb::MaterializedQueryResult>
run_checked_query(duckdb::Connection &con, const std::string &name,
                  const std::string &sql) {
  auto res = con.Query(sql);
  if (res->HasError()) {
    std::cerr << "CALCULATION_ERROR: query '" << name << "' failed\n";
    std::exit(20);
  }
  return res;
}

struct JsonRow {
  int32_t id;
  std::string category;
  int32_t weight;
  bool flag;
};

struct MonthEntry {
  std::string month;
  int32_t count;
};

}  // namespace

int main(int argc, char **argv) {
  const auto total_start = Clock::now();

  std::string sql_path;
  std::string parquet_path;
  std::string dummy_ext_path;
  for (int i = 1; i < argc; ++i) {
    std::string arg(argv[i]);
    if (arg == "--sql" && i + 1 < argc) {
      sql_path = argv[++i];
    } else if (arg == "--parquet" && i + 1 < argc) {
      parquet_path = argv[++i];
    } else if (arg == "--dummy-ext" && i + 1 < argc) {
      dummy_ext_path = argv[++i];
    } else if (arg == "--help" || arg == "-h") {
      std::cout << "Usage: probe --sql <probe.sql> --parquet "
                   "<fixture.parquet> [--dummy-ext <dummy.duckdb_extension>]\n";
      return 0;
    } else {
      std::cerr << "CALCULATION_ERROR: unknown argument\n";
      return 2;
    }
  }

  if (sql_path.empty() || parquet_path.empty()) {
    std::cerr << "CALCULATION_ERROR: both --sql and --parquet are required\n";
    return 2;
  }
  if (parquet_path.find('\'') != std::string::npos) {
    std::cerr
        << "CALCULATION_ERROR: parquet path must not contain single quotes\n";
    return 2;
  }
  if (dummy_ext_path.find('\'') != std::string::npos) {
    std::cerr << "CALCULATION_ERROR: dummy extension path must not contain "
                 "single quotes\n";
    return 2;
  }

  std::map<std::string, std::string> queries;
  std::string parse_error;
  if (!parse_sql_file(sql_path, queries, parse_error)) {
    std::cerr << "CALCULATION_ERROR: " << parse_error << "\n";
    return 20;
  }

  const auto init_start = Clock::now();
  duckdb::DBConfig config;
  config.SetOptionByName("allow_community_extensions", duckdb::Value(false));
  config.SetOptionByName("allow_unsigned_extensions", duckdb::Value(false));
  config.SetOptionByName("autoinstall_known_extensions", duckdb::Value(false));
  config.SetOptionByName("autoload_known_extensions", duckdb::Value(false));

  duckdb::DuckDB db(nullptr, &config);
  duckdb::Connection con(db);
  const auto init_end = Clock::now();

  const auto parquet_start = Clock::now();
  const std::string create_sql =
      replace_all(queries["create_parquet_fixture"], "__PARQUET_PATH__",
                  parquet_path);
  const std::string load_sql =
      replace_all(queries["load_parquet_fixture"], "__PARQUET_PATH__",
                  parquet_path);
  run_checked_query(con, "create_parquet_fixture", create_sql);

  std::ifstream parquet_check(parquet_path, std::ios::binary | std::ios::ate);
  if (!parquet_check.is_open() || parquet_check.tellg() <= 0) {
    std::cerr << "CALCULATION_ERROR: local Parquet fixture was not written\n";
    return 20;
  }
  const uint64_t parquet_bytes = static_cast<uint64_t>(parquet_check.tellg());
  parquet_check.close();

  run_checked_query(con, "load_parquet_fixture", load_sql);
  const auto parquet_end = Clock::now();

  // Query loaded extensions before disabling filesystem access, because
  // duckdb_extensions() inspects the extension directory when enumerating rows.
  auto ext_res =
      run_checked_query(con, "loaded_extensions", queries["loaded_extensions"]);
  std::vector<std::string> loaded_extensions;
  for (duckdb::idx_t i = 0; i < ext_res->RowCount(); ++i) {
    loaded_extensions.push_back(ext_res->GetValue(0, i).ToString());
  }

  // Test compile-time DISABLE_EXTENSION_LOAD before disabling external access,
  // so INSTALL and LOAD refusals prove compile-time disabling rather than
  // filesystem lockdown.
  const auto lockdown_start = Clock::now();
  const DenialResult pre_excel_install =
      assert_query_denied(con, "INSTALL excel");
  const DenialResult pre_excel_load = assert_query_denied(con, "LOAD excel");
  const DenialResult pre_httpfs_install =
      assert_query_denied(con, "INSTALL httpfs");
  const DenialResult pre_httpfs_load = assert_query_denied(con, "LOAD httpfs");
  DenialResult pre_path_load;
  if (!dummy_ext_path.empty()) {
    pre_path_load =
        assert_query_denied(con, "LOAD '" + dummy_ext_path + "'");
  }

  run_checked_query(con, "disable_external_access",
                    "SET enable_external_access = false");
  run_checked_query(con, "lock_configuration",
                    "SET lock_configuration = true");

  const DenialResult post_config_lock =
      assert_query_denied(con, "SET enable_external_access = true");
  const DenialResult post_external_access = assert_query_denied(
      con, "SELECT COUNT(*) FROM read_parquet('" + parquet_path + "')");
  const DenialResult post_excel_install =
      assert_query_denied(con, "INSTALL excel");
  const DenialResult post_excel_load = assert_query_denied(con, "LOAD excel");
  const DenialResult post_httpfs_install =
      assert_query_denied(con, "INSTALL httpfs");
  const DenialResult post_httpfs_load = assert_query_denied(con, "LOAD httpfs");
  const auto lockdown_end = Clock::now();

  const auto queries_start = Clock::now();
  auto version_res = run_checked_query(con, "version", "SELECT version()");
  const std::string duckdb_version = version_res->GetValue(0, 0).ToString();

  auto xlsx_res = run_checked_query(
      con, "xlsx_driver_check",
      "SELECT COUNT(*) FROM ST_Drivers() WHERE upper(short_name) = 'XLSX'");
  const bool xlsx_driver_registered =
      xlsx_res->GetValue(0, 0).GetValue<int64_t>() > 0;

  auto json_res =
      run_checked_query(con, "json_extract_rows", queries["json_extract_rows"]);
  std::vector<JsonRow> json_rows;
  for (duckdb::idx_t i = 0; i < json_res->RowCount(); ++i) {
    JsonRow row;
    row.id = json_res->GetValue(0, i).GetValue<int32_t>();
    row.category = json_res->GetValue(1, i).ToString();
    row.weight = json_res->GetValue(2, i).GetValue<int32_t>();
    row.flag = json_res->GetValue(3, i).GetValue<bool>();
    json_rows.push_back(row);
  }

  auto month_res =
      run_checked_query(con, "month_counts_ny", queries["month_counts_ny"]);
  std::vector<MonthEntry> month_breakdown;
  for (duckdb::idx_t i = 0; i < month_res->RowCount(); ++i) {
    MonthEntry entry;
    entry.month = month_res->GetValue(0, i).ToString();
    entry.count = month_res->GetValue(1, i).GetValue<int32_t>();
    month_breakdown.push_back(entry);
  }

  auto transform_res =
      run_checked_query(con, "transform_point", queries["transform_point"]);
  const double transform_x = transform_res->GetValue(0, 0).GetValue<double>();
  const double transform_y = transform_res->GetValue(1, 0).GetValue<double>();

  auto crs_res = run_checked_query(con, "transform_projected_crs",
                                   queries["transform_projected_crs"]);
  const double crs_x = crs_res->GetValue(0, 0).GetValue<double>();
  const double crs_y = crs_res->GetValue(1, 0).GetValue<double>();

  auto intersect_res = run_checked_query(con, "polygon_intersects",
                                         queries["polygon_intersects"]);
  const bool overlapping_intersects =
      intersect_res->GetValue(0, 0).GetValue<bool>();
  const bool disjoint_intersects =
      intersect_res->GetValue(1, 0).GetValue<bool>();

  auto buffer_res =
      run_checked_query(con, "buffer_area", queries["buffer_area"]);
  const double buffer_area = buffer_res->GetValue(0, 0).GetValue<double>();

  auto proj_meta_res =
      run_checked_query(con, "proj_metadata", queries["proj_metadata"]);
  const std::string proj_version = proj_meta_res->GetValue(0, 0).ToString();
  const std::string proj_compiled_version =
      proj_meta_res->GetValue(1, 0).ToString();
  const auto queries_end = Clock::now();
  const auto total_end = Clock::now();

  const char *home_env = std::getenv("HOME");
  const char *ext_dir_env = std::getenv("DUCKDB_EXTENSION_DIRECTORY");

  std::ostringstream out;
  out << "{\n";
  out << "  \"duckdbVersion\": " << json_escape(duckdb_version) << ",\n";
  out << "  \"parquetFixtureBytes\": " << parquet_bytes << ",\n";
  out << "  \"xlsxDriverRegistered\": "
      << (xlsx_driver_registered ? "true" : "false") << ",\n";
  out << "  \"env\": {\n";
  out << "    \"homeSet\": "
      << ((home_env != nullptr && std::strlen(home_env) > 0) ? "true" : "false")
      << ",\n";
  out << "    \"extensionDirUnset\": "
      << ((ext_dir_env == nullptr || std::strlen(ext_dir_env) == 0) ? "true"
                                                                    : "false")
      << "\n";
  out << "  },\n";
  out << "  \"projData\": {\n";
  out << "    \"source\": \"embedded_memvfs\",\n";
  out << "    \"projVersion\": " << json_escape(proj_version) << ",\n";
  out << "    \"projCompiledVersion\": " << json_escape(proj_compiled_version)
      << "\n";
  out << "  },\n";
  out << "  \"loadedExtensions\": [";
  for (size_t i = 0; i < loaded_extensions.size(); ++i) {
    if (i > 0) {
      out << ", ";
    }
    out << json_escape(loaded_extensions[i]);
  }
  out << "],\n";
  out << "  \"jsonRows\": [\n";
  for (size_t i = 0; i < json_rows.size(); ++i) {
    out << "    {\"id\": " << json_rows[i].id
        << ", \"category\": " << json_escape(json_rows[i].category)
        << ", \"weight\": " << json_rows[i].weight
        << ", \"flag\": " << (json_rows[i].flag ? "true" : "false") << "}";
    if (i + 1 < json_rows.size()) {
      out << ",";
    }
    out << "\n";
  }
  out << "  ],\n";
  out << "  \"monthCounts\": [";
  for (size_t i = 0; i < month_breakdown.size(); ++i) {
    if (i > 0) {
      out << ", ";
    }
    out << month_breakdown[i].count;
  }
  out << "],\n";
  out << "  \"monthBreakdown\": [\n";
  for (size_t i = 0; i < month_breakdown.size(); ++i) {
    out << "    {\"month\": " << json_escape(month_breakdown[i].month)
        << ", \"count\": " << month_breakdown[i].count << "}";
    if (i + 1 < month_breakdown.size()) {
      out << ",";
    }
    out << "\n";
  }
  out << "  ],\n";
  out << "  \"x\": " << json_double(transform_x) << ",\n";
  out << "  \"y\": " << json_double(transform_y) << ",\n";
  out << "  \"projectedCrsPoint\": {\"x\": " << json_double(crs_x)
      << ", \"y\": " << json_double(crs_y) << "},\n";
  out << "  \"intersects\": " << (overlapping_intersects ? "true" : "false")
      << ",\n";
  out << "  \"disjointIntersects\": "
      << (disjoint_intersects ? "true" : "false") << ",\n";
  out << "  \"bufferArea\": " << json_double(buffer_area) << ",\n";
  out << "  \"denials\": {\n";
  out << "    \"preLockdown\": {\n";
  out << "      \"excel\": {\n";
  out << "        \"install\": " << json_denial(pre_excel_install) << ",\n";
  out << "        \"load\": " << json_denial(pre_excel_load) << "\n";
  out << "      },\n";
  out << "      \"httpfs\": {\n";
  out << "        \"install\": " << json_denial(pre_httpfs_install) << ",\n";
  out << "        \"load\": " << json_denial(pre_httpfs_load) << "\n";
  out << "      },\n";
  out << "      \"pathLoad\": " << json_denial(pre_path_load) << "\n";
  out << "    },\n";
  out << "    \"postLockdown\": {\n";
  out << "      \"configLock\": " << json_denial(post_config_lock) << ",\n";
  out << "      \"externalAccess\": " << json_denial(post_external_access)
      << ",\n";
  out << "      \"excel\": {\n";
  out << "        \"install\": " << json_denial(post_excel_install) << ",\n";
  out << "        \"load\": " << json_denial(post_excel_load) << "\n";
  out << "      },\n";
  out << "      \"httpfs\": {\n";
  out << "        \"install\": " << json_denial(post_httpfs_install) << ",\n";
  out << "        \"load\": " << json_denial(post_httpfs_load) << "\n";
  out << "      }\n";
  out << "    }\n";
  out << "  },\n";
  out << "  \"timingsMs\": {\n";
  out << "    \"dbInitMs\": " << json_double(elapsed_ms(init_start, init_end))
      << ",\n";
  out << "    \"parquetRoundtripMs\": "
      << json_double(elapsed_ms(parquet_start, parquet_end)) << ",\n";
  out << "    \"lockdownMs\": "
      << json_double(elapsed_ms(lockdown_start, lockdown_end)) << ",\n";
  out << "    \"queriesMs\": "
      << json_double(elapsed_ms(queries_start, queries_end)) << ",\n";
  out << "    \"totalMs\": " << json_double(elapsed_ms(total_start, total_end))
      << "\n";
  out << "  }\n";
  out << "}\n";

  std::cout << out.str();
  return 0;
}
