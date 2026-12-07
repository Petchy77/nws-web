(() => {
  const form = document.getElementById("staffing-form");
  const role = form.elements.namedItem("role");
  document.querySelectorAll("[data-staffing-role]").forEach((link) => {
    link.addEventListener("click", () => {
      role.value = link.dataset.staffingRole;
    });
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const fields = {
      company: "Company / บริษัท",
      email: "Work email / อีเมลติดต่อ",
      role: "Role needed / ตำแหน่ง",
      headcount: "Headcount / จำนวนคน",
      worksite: "Worksite / สถานที่ทำงาน",
      duration: "Project duration / ระยะเวลา",
      notes: "Additional details / รายละเอียดเพิ่มเติม"
    };
    const body = Object.entries(fields)
      .map(([key, label]) => label + ": " + String(data.get(key) || "").trim())
      .join("\n");
    location.href = "mailto:support@nwsthai.com?subject=IT%20Outsourcing%20Inquiry&body=" + encodeURIComponent(body);
  });
  form.hidden = false;
})();
