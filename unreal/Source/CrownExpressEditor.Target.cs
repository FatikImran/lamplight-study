using UnrealBuildTool;

public class CrownExpressEditorTarget : TargetRules
{
    public CrownExpressEditorTarget(TargetInfo Target) : base(Target)
    {
        Type = TargetType.Editor;
        DefaultBuildSettings = BuildSettingsVersion.V5;
        IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
        ExtraModuleNames.Add("CrownExpress");
    }
}
